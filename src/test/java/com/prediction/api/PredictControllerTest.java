package com.prediction.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class PredictControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void predictReturnsBaselineCurveWithReferences() throws Exception {
        mockMvc.perform(multipart("/api/predict")
                        .param("text", "三毛水果艺术")
                        .param("datePosted", "1507148136")
                        .param("topK", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.mode").value("baseline"))
                .andExpect(jsonPath("$.data.prediction.length()").value(30))
                .andExpect(jsonPath("$.data.references.length()", Matchers.greaterThan(0)));
    }

    @Test
    void predictWithImageUpload() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "test.jpg", "image/jpeg",
                new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x0A});
        mockMvc.perform(multipart("/api/predict")
                        .file(file)
                        .param("text", "美食教程")
                        .param("datePosted", "1507148136")
                        .param("topK", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.prediction.length()").value(30));
    }

    @Test
    void predictAcceptsOptionalAccountFields() throws Exception {
        mockMvc.perform(multipart("/api/predict")
                        .param("text", "美食教程")
                        .param("datePosted", "1507148136")
                        .param("tags", "food", "travel")
                        .param("userId", "demo")
                        .param("contacts", "12")
                        .param("photoCount", "340")
                        .param("meanViews", "75.5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.prediction.length()").value(30));
    }

    @Test
    void predictRejectsNegativeAccountFields() throws Exception {
        mockMvc.perform(multipart("/api/predict")
                        .param("text", "美食教程")
                        .param("datePosted", "1507148136")
                        .param("contacts", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400));
    }

    @Test
    void predictRequiresText() throws Exception {
        mockMvc.perform(multipart("/api/predict"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400));
    }

    @Test
    void getOnPredictReturns405() throws Exception {
        mockMvc.perform(get("/api/predict"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value(405));
    }

    @Test
    void predictAlwaysReturnsThirtyDayCurve() throws Exception {
        mockMvc.perform(multipart("/api/predict")
                        .param("text", "zzzzzzzzzzzzzzzzzz")
                        .param("datePosted", "1507148136"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.prediction.length()").value(30));
    }
}
