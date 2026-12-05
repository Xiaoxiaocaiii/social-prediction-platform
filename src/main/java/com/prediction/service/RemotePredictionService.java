package com.prediction.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.prediction.config.AppProperties;
import com.prediction.data.ReferenceCase;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/** Calls the local ICIP/v78 Python model service over HTTP. */
@Service
public class RemotePredictionService implements PredictionService {

    private static final int SEQUENCE_LENGTH = 30;

    private final AppProperties props;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public RemotePredictionService(AppProperties props, ObjectMapper objectMapper) {
        this.props = props;
        this.objectMapper = objectMapper;
    }

    @Override
    public PredictionResult predict(PredictionRequest request) {
        String payload;
        try {
            payload = objectMapper.writeValueAsString(body(request));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("预测请求无法序列化", e);
        }
        HttpRequest httpRequest = HttpRequest.newBuilder()
                .uri(URI.create(props.remotePredictionUrl()))
                .timeout(Duration.ofSeconds(props.remotePredictionTimeoutSeconds()))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();
        HttpResponse<String> response;
        try {
            response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("预测请求被中断", e);
        } catch (IOException e) {
            throw new IllegalStateException("无法连接本地 v78 模型服务，请确认服务已启动", e);
        }
        if (response.statusCode() != 200) {
            throw new IllegalStateException(errorMessage(response));
        }
        JsonNode root;
        try {
            root = objectMapper.readTree(response.body());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("模型服务返回内容无法解析", e);
        }
        double[] prediction = numbers(root.path("prediction"), "prediction");
        if (prediction.length != SEQUENCE_LENGTH) {
            throw new IllegalStateException("模型返回的预测长度不是 30");
        }
        List<ReferenceCase> cases = new ArrayList<>();
        for (JsonNode node : root.path("references")) {
            cases.add(new ReferenceCase(
                    node.path("imageId").asText(""),
                    node.path("score").asDouble(0),
                    node.path("text").asText(""),
                    node.path("datePosted").asLong(0),
                    strings(node.path("tags")),
                    numbers(node.path("curve"), "curve")));
        }
        int referenceCount = root.path("referenceCount").asInt(cases.size());
        return new PredictionResult(
                "v78",
                "本结果由 ICIP 历史案例检索和 v78 模型计算得到，输出为模型值。",
                prediction,
                List.of(),
                cases,
                null,
                null,
                "ICIP 历史案例检索：图文余弦相似度（文本 0.6 / 图片 0.4）结合元数据匹配与时间衰减，取前 "
                        + referenceCount + " 条",
                "v78 模型基于检索到的参考案例输出第 1 至第 30 天的预测值",
                false,
                request.imageBytes() != null && request.imageBytes().length > 0,
                root.path("outputScale").asText(""),
                referenceCount,
                strings(root.path("unknownTags")),
                strings(root.path("missingInputs")));
    }

    private Map<String, Object> body(PredictionRequest request) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("text", request.text());
        body.put("datePosted", request.datePostedEpochSeconds());
        body.put("imageBase64", request.imageBytes() == null || request.imageBytes().length == 0
                ? null
                : Base64.getEncoder().encodeToString(request.imageBytes()));
        body.put("userId", request.userId());
        body.put("tags", request.tags());
        body.put("contacts", request.contacts());
        body.put("photoCount", request.photoCount());
        body.put("meanViews", request.meanViews());
        return body;
    }

    private static List<String> strings(JsonNode array) {
        List<String> values = new ArrayList<>();
        for (JsonNode node : array) {
            values.add(node.asText(""));
        }
        return values;
    }

    private static double[] numbers(JsonNode array, String field) {
        double[] values = new double[array.size()];
        for (int i = 0; i < array.size(); i++) {
            JsonNode node = array.get(i);
            if (!node.isNumber() || !Double.isFinite(node.doubleValue())) {
                throw new IllegalStateException("模型返回的 " + field + " 含有无效数值");
            }
            values[i] = node.doubleValue();
        }
        return values;
    }

    private String errorMessage(HttpResponse<String> response) {
        try {
            String error = objectMapper.readTree(response.body()).path("error").asText("");
            if (!error.isBlank()) {
                return "模型服务返回错误：" + error;
            }
        } catch (JsonProcessingException ignored) {
            // Fall through to the status based message.
        }
        return "模型服务返回 HTTP " + response.statusCode();
    }
}
