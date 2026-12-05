"""Local ICIP/v78 prediction service. See README.md for its contract."""

import ast
import base64
import binascii
import gc
import importlib.util
import io
import json
import math
import os
import sys
import uuid
from argparse import Namespace
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "algorithm-v78"
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"

import numpy as np
import pandas as pd
import spacy
import torch
from angle_emb import AnglE
from PIL import Image, UnidentifiedImageError
from sklearn.model_selection import train_test_split
from transformers import BlipForConditionalGeneration, BlipProcessor, ViTImageProcessor, ViTModel

sys.path.insert(0, str(ROOT / "social-prediction" / "src"))
from prediction_lstm_v78 import PredictionLSTM

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_REQUEST_BYTES = 15 * 1024 * 1024
RETRIEVAL_COUNT = 500
TEXT_MAX_LENGTH = 10000
DISPLAY_REFERENCE_LIMIT = 30


def tag_mapping(dataset, image_info):
    """Reconstruct the original first-seen tag IDs and verify every row."""
    raw = image_info.drop_duplicates(subset=["FlickrId"]).set_index("FlickrId")
    mapping = {}
    for image_id, encoded in zip(dataset["image_id"], dataset["tags"]):
        tags = ast.literal_eval(raw.at[image_id, "Tags"])
        if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
            raise ValueError("Invalid original tag data")
        actual = []
        for tag in tags:
            if tag not in mapping:
                mapping[tag] = len(mapping) + 1
            actual.append(mapping[tag])
        if actual != list(encoded):
            raise ValueError("Original tag encoding does not match dataset.pkl")
    return mapping


def parse_image(encoded):
    """Return a decoded RGB image, or None when no image was provided."""
    if encoded is None:
        return None
    if not isinstance(encoded, str) or len(encoded) > ((MAX_IMAGE_BYTES + 2) // 3) * 4:
        raise ValueError("imageBase64 must contain an image of at most 10 MB")
    try:
        image_bytes = base64.b64decode(encoded, validate=True)
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("image must be at most 10 MB")
        with Image.open(io.BytesIO(image_bytes)) as image:
            return image.convert("RGB")
    except (binascii.Error, UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("imageBase64 is not a valid image") from exc


def parse_request(body):
    """Normalize the request. Only text and datePosted are required.

    Missing image or account data is recorded in ``missing`` and handled the
    way the preprocessing code handles it: a missing image becomes the "0"
    caption plus a zero image vector, and a missing account number falls into
    the retrieval "unknown" bucket instead of counting as 0.
    """
    if not isinstance(body, dict):
        raise ValueError("Request must be a JSON object")
    text = body.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > TEXT_MAX_LENGTH:
        raise ValueError(f"text must be a non-empty string of at most {TEXT_MAX_LENGTH} characters")
    tags = body.get("tags")
    if tags is None:
        tags = []
    if not isinstance(tags, list) or len(tags) > 100 or not all(
        isinstance(tag, str) and tag.strip() and len(tag) <= 200 for tag in tags
    ):
        raise ValueError("tags must be a list of at most 100 non-empty strings")
    user_id = body.get("userId")
    if user_id is None:
        user_id = ""
    if not isinstance(user_id, str) or len(user_id) > 200:
        raise ValueError("userId must be a string of at most 200 characters")
    date = body.get("datePosted")
    if isinstance(date, bool) or not isinstance(date, (int, float)) or not math.isfinite(date):
        raise ValueError("datePosted must be a Unix timestamp in seconds")
    if pd.isna(pd.to_datetime(date, unit="s", errors="coerce", utc=True)):
        raise ValueError("datePosted is outside the supported timestamp range")

    missing = []
    if not user_id.strip():
        missing.append("userId")
    if not tags:
        missing.append("tags")
    numbers = {}
    for name in ("contacts", "photoCount", "meanViews"):
        value = body.get(name)
        if value is None:
            numbers[name] = math.nan
            missing.append(name)
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
            raise ValueError(f"{name} must be a finite non-negative number when provided")
        numbers[name] = float(value)
    image = parse_image(body.get("imageBase64"))
    if image is None:
        missing.append("image")

    return {
        "text": text.strip(),
        "image": image,
        "userId": user_id.strip(),
        "tags": tags,
        "datePosted": float(date),
        "contacts": numbers["contacts"],
        "photoCount": numbers["photoCount"],
        "meanViews": numbers["meanViews"],
        "missing": missing,
    }


def snapshot(folder, revision):
    path = DATA / folder / "snapshots" / revision
    if not path.is_dir():
        raise RuntimeError(f"Required model snapshot missing in {folder}: {revision}")
    return path


class V78Service:
    def __init__(self):
        torch.set_num_threads(2)
        dataset = pd.read_pickle(DATA / "dataset.pkl")
        self.tags = tag_mapping(dataset, pd.read_csv(DATA / "img_info_TRAIN.csv"))
        self.tag_names = {encoded: name for name, encoded in self.tags.items()}
        self.bank, _ = train_test_split(dataset, test_size=0.2, random_state=42)
        self.bank = self.bank.reset_index(drop=True)
        spec = importlib.util.spec_from_file_location("original_retrieval_v2", DATA / "3_retrieval_v2.py")
        self.retrieval = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.retrieval)
        self.bank_data = self.retrieval.build_bank_data(self.bank)
        self.args = Namespace(strict_temporal=False, text_weight=0.6, image_weight=0.4,
                              meta_floor=0.15, time_tau=30.0, time_floor=0.1,
                              retrieval_num=RETRIEVAL_COUNT)
        self.model = PredictionLSTM(retrieval_num=RETRIEVAL_COUNT, threshold_of_RRCP=0, seq_length=30)
        checkpoint = torch.load(DATA / "checkpoint_4_epoch.pkl", map_location="cpu", weights_only=False)
        self.model.load_state_dict(checkpoint["model_state_dict"], strict=True)
        self.model.eval()
        self.nlp = spacy.load("en_core_web_sm")

    def predict(self, body):
        request = parse_request(body)
        text = request["text"]
        image = request["image"]
        with torch.inference_mode():
            if image is None:
                # Same handling as 2_preprocess.py: no image means the "0" caption
                # and a zero image vector.
                caption = "0"
                image_vector = np.zeros((1, 768), dtype=np.float32)
            else:
                blip = snapshot("models--Salesforce--blip-image-captioning-large",
                                "353689b859fcf0523410b1806dace5fb46ecdf41")
                processor = BlipProcessor.from_pretrained(blip, use_fast=True, local_files_only=True)
                encoder = BlipForConditionalGeneration.from_pretrained(blip, local_files_only=True).eval()
                caption = processor.decode(encoder.generate(**processor(image, return_tensors="pt"))[0],
                                           skip_special_tokens=True)
                del encoder, processor
                gc.collect()
                vit = snapshot("models--google--vit-base-patch16-224-in21k",
                               "b4569560a39a0f1af58e3ddaf17facf20ab919b0")
                processor = ViTImageProcessor.from_pretrained(vit, local_files_only=True)
                encoder = ViTModel.from_pretrained(vit, local_files_only=True).eval()
                image_vector = encoder(**processor(images=image, return_tensors="pt")).last_hidden_state.mean(dim=1).cpu().numpy()
                del encoder, processor
                gc.collect()
            merged_text = text + caption
            angle = snapshot("models--SeanLee97--angle-bert-base-uncased-nli-en-v1",
                             "93b5216270e09ad9c05e7e407cc364f574aab4c2")
            encoder = AnglE.from_pretrained(angle, pooling_strategy="cls_avg").to("cpu")
            text_vector = encoder.encode(merged_text, to_numpy=True)
            del encoder
            gc.collect()
            doc = self.nlp(merged_text)
            unknown_tags = [tag for tag in request["tags"] if tag not in self.tags]
            # Empty tags keep the code's "no tag" sentinel value 0.
            encoded_tags = [self.tags.get(tag, -1) for tag in request["tags"]] or [0]
            query = {
                "image_id": "new-" + uuid.uuid4().hex,
                "date_posted": request["datePosted"],
                "user_id": request["userId"],
                "tags": encoded_tags,
                "contacts": request["contacts"],
                "photo_count": request["photoCount"],
                "mean_views": request["meanViews"],
                "nouns": [token.text for token in doc if token.pos_ == "NOUN"],
                "verbs": [token.text for token in doc if token.pos_ == "VERB"],
                "mean_pooling_vec": image_vector.tolist(),
                "merged_text_vec": text_vector.tolist(),
            }
            candidates = self.retrieval.select_candidates(pd.DataFrame([query]), 0, self.bank,
                                                          self.bank_data, self.args)
            if candidates is None or len(candidates["index"]) != RETRIEVAL_COUNT:
                raise RuntimeError("Retrieval did not return 500 reference items")
            refs = self.bank.iloc[candidates["index"]]

            def tensor(values):
                return torch.as_tensor(np.asarray(values, dtype=np.float32))

            visual = np.stack([np.asarray(v).reshape(768) for v in refs["cls_vec"]])
            textual = np.stack([np.asarray(v).reshape(768) for v in refs["merged_text_vec"]])
            curves = np.stack([np.asarray(v).reshape(30) for v in refs["label"]])
            result = self.model(tensor(image_vector), tensor(text_vector), tensor(visual).unsqueeze(0),
                                tensor(textual).unsqueeze(0), tensor(curves).unsqueeze(0), None,
                                tensor(candidates["similarity"]).unsqueeze(0))
        if result.shape != (1, 1, 30) or not torch.isfinite(result).all():
            raise RuntimeError("Model returned an invalid prediction")
        return {
            "mode": "v78",
            "prediction": result[0, 0].tolist(),
            "outputScale": "log2(Day_i / i + 1)",
            "referenceCount": len(refs),
            "references": self.reference_cases(refs, candidates["similarity"]),
            "unknownTags": unknown_tags,
            "missingInputs": request["missing"],
            "retrieval": {"strictTemporal": False, "bank": "ICIP training split, random_state=42"},
        }

    def reference_cases(self, refs, scores):
        """Describe the top reference cases so the page can show what was used."""
        cases = []
        for position in range(min(DISPLAY_REFERENCE_LIMIT, len(refs))):
            row = refs.iloc[position]
            tags = [self.tag_names[encoded] for encoded in row["tags"]
                    if isinstance(encoded, (int, np.integer)) and int(encoded) in self.tag_names]
            cases.append({
                "imageId": str(row["image_id"]),
                "score": float(scores[position]),
                "text": str(row["text"]),
                "datePosted": int(row["date_posted"]),
                "tags": tags,
                "curve": [float(value) for value in np.asarray(row["label"]).reshape(-1)],
            })
        return cases


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, body):
        encoded = json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path == "/health":
            self.respond(200, {"status": "ready", "model": "v78"})
        else:
            self.respond(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/predict":
            self.respond(404, {"error": "Not found"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > MAX_REQUEST_BYTES:
                raise ValueError("Invalid request size")
            body = json.loads(self.rfile.read(size))
            self.respond(200, self.server.service.predict(body))
        except (ValueError, json.JSONDecodeError) as exc:
            self.respond(400, {"error": str(exc)})
        except Exception as exc:
            print(f"Prediction failed: {exc}", file=sys.stderr, flush=True)
            self.respond(500, {"error": "Prediction failed; see service log"})


def main():
    service = V78Service()
    server = HTTPServer(("127.0.0.1", 5001), Handler)
    server.service = service
    print("v78 service ready at http://127.0.0.1:5001", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
