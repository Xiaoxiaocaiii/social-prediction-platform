package com.prediction.api;

import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReferenceImageController {

    private final Path imageDirectory;

    public ReferenceImageController(
            @Value("${app.reference-images-dir:${user.dir}/data/train_imgs}") String imageDirectory) {
        this.imageDirectory = Path.of(imageDirectory).toAbsolutePath().normalize();
    }

    @GetMapping("/api/reference-images/{imageId}")
    public ResponseEntity<Resource> image(@PathVariable String imageId) {
        if (!imageId.matches("[0-9]{1,20}")) {
            return ResponseEntity.notFound().build();
        }
        Path image = imageDirectory.resolve(imageId + ".jpg");
        if (!Files.isRegularFile(image, LinkOption.NOFOLLOW_LINKS) || !Files.isReadable(image)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS))
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(image));
    }
}
