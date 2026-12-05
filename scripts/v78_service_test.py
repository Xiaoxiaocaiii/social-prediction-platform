import base64
import io
import math
import unittest

import pandas as pd
from PIL import Image

from v78_service import parse_request, tag_mapping


def full_request():
    image = io.BytesIO()
    Image.new("RGB", (2, 2), "white").save(image, format="PNG")
    return {
        "text": "a photo",
        "imageBase64": base64.b64encode(image.getvalue()).decode("ascii"),
        "userId": "example",
        "tags": ["art"],
        "contacts": 0,
        "photoCount": 0,
        "meanViews": 0,
        "datePosted": 1507148136,
    }


class ParsedRequestTest(unittest.TestCase):
    def test_full_request_has_no_missing_fields(self):
        request = parse_request(full_request())
        self.assertEqual(request["image"].size, (2, 2))
        self.assertEqual(request["tags"], ["art"])
        self.assertEqual(request["missing"], [])

    def test_only_text_and_date_are_required(self):
        request = parse_request({"text": "a photo", "datePosted": 1507148136})
        self.assertIsNone(request["image"])
        self.assertEqual(request["userId"], "")
        self.assertEqual(request["tags"], [])
        self.assertTrue(math.isnan(request["contacts"]))
        self.assertEqual(
            request["missing"],
            ["userId", "tags", "contacts", "photoCount", "meanViews", "image"],
        )

    def test_invalid_fields_are_rejected(self):
        for field, value in [
            ("text", ""), ("text", 12), ("text", "x" * 10001),
            ("userId", 5), ("userId", "x" * 201),
            ("tags", "art"), ("tags", ["art", 5]), ("tags", [""]),
            ("contacts", -1), ("photoCount", -1), ("meanViews", float("nan")),
            ("contacts", True), ("datePosted", None), ("datePosted", "1507148136"),
            ("imageBase64", ""), ("imageBase64", "not-an-image"),
        ]:
            body = full_request()
            body[field] = value
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                parse_request(body)

    def test_missing_keys_fall_back_to_absent_inputs(self):
        body = full_request()
        for key in ("imageBase64", "userId", "tags", "contacts", "photoCount", "meanViews"):
            body.pop(key)
        request = parse_request(body)
        self.assertIsNone(request["image"])
        self.assertTrue(math.isnan(request["meanViews"]))
        self.assertEqual(request["missing"], ["userId", "tags", "contacts", "photoCount", "meanViews", "image"])

    def test_reconstruct_and_verify_tags(self):
        dataset = pd.DataFrame({"image_id": [10, 11, 12], "tags": [[1, 2], [], [2, 3]]})
        source = pd.DataFrame({"FlickrId": [10, 11, 12], "Tags": ['["a", "b"]', '[]', '["b", "c"]']})
        self.assertEqual(tag_mapping(dataset, source), {"a": 1, "b": 2, "c": 3})
        dataset.at[2, "tags"] = [3, 2]
        with self.assertRaises(ValueError):
            tag_mapping(dataset, source)


if __name__ == "__main__":
    unittest.main()
