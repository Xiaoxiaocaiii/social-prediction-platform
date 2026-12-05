package com.prediction.service;

import java.util.List;

/**
 * Normalized prediction input. Only text and the posting time are required;
 * the remaining fields stay null when the caller does not provide them, and the
 * model service applies the same handling as the preprocessing code.
 */
public record PredictionRequest(
        String text,
        Long datePostedEpochSeconds,
        byte[] imageBytes,
        String userId,
        List<String> tags,
        Double contacts,
        Double photoCount,
        Double meanViews,
        int topK) {
}
