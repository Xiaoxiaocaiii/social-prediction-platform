package com.prediction.data;

import java.util.List;

/** A similar ICIP historical case used by the v78 predictor. */
public record ReferenceCase(
        String imageId,
        double score,
        String text,
        long datePosted,
        List<String> tags,
        double[] curve) {
}
