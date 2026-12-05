package com.prediction.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ReferenceImageControllerTest {

    @TempDir
    Path directory;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new ReferenceImageController(directory.toString())).build();
    }

    @Test
    void servesOnlyTheRequestedJpeg() throws Exception {
        byte[] image = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xd9};
        Files.write(directory.resolve("23647573678.jpg"), image);

        mvc.perform(get("/api/reference-images/23647573678"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(image));
    }

    @Test
    void rejectsInvalidOrMissingImages() throws Exception {
        Files.writeString(directory.resolve("secret.jpg"), "private");
        Files.createDirectory(directory.resolve("12.jpg"));

        mvc.perform(get("/api/reference-images/secret")).andExpect(status().isNotFound());
        mvc.perform(get("/api/reference-images/123.jpg")).andExpect(status().isNotFound());
        mvc.perform(get("/api/reference-images/123456789012345678901")).andExpect(status().isNotFound());
        mvc.perform(get("/api/reference-images/999")).andExpect(status().isNotFound());
        mvc.perform(get("/api/reference-images/12")).andExpect(status().isNotFound());
    }
}
