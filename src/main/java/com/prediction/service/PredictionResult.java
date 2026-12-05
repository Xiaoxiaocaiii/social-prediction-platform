package com.prediction.service;

import com.prediction.data.ReferenceCase;
import com.prediction.data.ReferenceHit;
import java.util.List;

public record PredictionResult(
        String mode,
        String note,
        double[] prediction,
        List<ReferenceHit> references,
        List<ReferenceCase> referenceCases,
        Integer matchedCount,
        Integer usedSampleCount,
        String retrievalMethod,
        String aggregationMethod,
        Boolean fallback,
        Boolean imageUsed,
        String outputScale,
        Integer referenceCount,
        List<String> unknownTags,
        List<String> missingInputs) {

    public PredictionResult(
            String mode,
            String note,
            double[] prediction,
            List<ReferenceHit> references,
            Integer matchedCount,
            Integer usedSampleCount,
            String retrievalMethod,
            String aggregationMethod,
            Boolean fallback,
            Boolean imageUsed) {
        this(mode, note, prediction, references, List.of(), matchedCount, usedSampleCount,
                retrievalMethod, aggregationMethod, fallback, imageUsed, null, null,
                List.of(), List.of());
    }
}
