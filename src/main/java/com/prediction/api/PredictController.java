package com.prediction.api;

import com.prediction.common.ApiResponse;
import com.prediction.service.PredictionRequest;
import com.prediction.service.PredictionResult;
import com.prediction.service.PredictionServiceSelector;
import java.io.IOException;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class PredictController {

    private final PredictionServiceSelector predictionServiceSelector;

    public PredictController(PredictionServiceSelector predictionServiceSelector) {
        this.predictionServiceSelector = predictionServiceSelector;
    }

    @PostMapping(value = "/predict", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<PredictionResult>> predict(
            @RequestParam("text") String text,
            @RequestParam("datePosted") long datePosted,
            @RequestParam(defaultValue = "30") int topK,
            @RequestParam(required = false) String userId,
            @RequestParam(required = false) List<String> tags,
            @RequestParam(required = false) Double contacts,
            @RequestParam(required = false) Double photoCount,
            @RequestParam(required = false) Double meanViews,
            @RequestPart(value = "file", required = false) MultipartFile file) throws IOException {
        if (text == null || text.isBlank()) {
            return ResponseEntity.badRequest().body(ApiResponse.error(400, "text 不能为空"));
        }
        if (datePosted <= 0) {
            return ResponseEntity.badRequest().body(ApiResponse.error(400, "datePosted 必须是有效的秒级时间戳"));
        }
        for (Double value : new Double[] {contacts, photoCount, meanViews}) {
            if (value != null && (!Double.isFinite(value) || value < 0)) {
                return ResponseEntity.badRequest()
                        .body(ApiResponse.error(400, "账号资料必须是非负数，未知时请留空"));
            }
        }
        byte[] imageBytes = null;
        if (file != null && !file.isEmpty()) {
            if (file.getContentType() == null || !file.getContentType().startsWith("image/")) {
                return ResponseEntity.badRequest().body(ApiResponse.error(400, "只支持图片文件"));
            }
            imageBytes = file.getBytes();
        }
        List<String> normalizedTags = tags == null
                ? List.of()
                : tags.stream().map(String::trim).filter(tag -> !tag.isEmpty()).toList();
        PredictionRequest request = new PredictionRequest(
                text.trim(), datePosted, imageBytes, userId, normalizedTags,
                contacts, photoCount, meanViews, topK);
        return ResponseEntity.ok(ApiResponse.ok(predictionServiceSelector.current().predict(request)));
    }
}
