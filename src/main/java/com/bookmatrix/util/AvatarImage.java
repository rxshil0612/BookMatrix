package com.bookmatrix.util;

import com.bookmatrix.exception.ValidationException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Iterator;

/** Decodes only supported image formats and writes a new PNG without the source metadata. */
public final class AvatarImage {
    public static final long MAX_UPLOAD_BYTES = 900 * 1024L;
    private static final int MAX_EDGE = 4096;
    private static final int AVATAR_EDGE = 192;

    private AvatarImage() { }

    public static byte[] normalize(InputStream source) {
        try (var input = new MemoryCacheImageInputStream(source)) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalidImage();
            ImageReader reader = readers.next();
            try {
                if (!"png".equalsIgnoreCase(reader.getFormatName()) && !"jpeg".equalsIgnoreCase(reader.getFormatName())) {
                    throw invalidImage();
                }
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width < 1 || height < 1 || width > MAX_EDGE || height > MAX_EDGE) {
                    throw ValidationException.forField("photo", "Use a photo up to 4096 pixels on each side.");
                }
                int edge = Math.min(width, height);
                var region = reader.getDefaultReadParam();
                region.setSourceRegion(new Rectangle((width - edge) / 2, (height - edge) / 2, edge, edge));
                int step = Math.max(1, edge / (2 * AVATAR_EDGE));
                region.setSourceSubsampling(step, step, 0, 0);
                return encodeThumbnail(reader.read(0, region));
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException ex) {
            throw invalidImage();
        }
    }

    private static byte[] encodeThumbnail(BufferedImage photo) throws IOException {
        var thumbnail = new BufferedImage(AVATAR_EDGE, AVATAR_EDGE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = thumbnail.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.drawImage(photo, 0, 0, AVATAR_EDGE, AVATAR_EDGE, null);
        } finally {
            graphics.dispose();
        }
        var output = new ByteArrayOutputStream();
        if (!ImageIO.write(thumbnail, "png", output)) throw new IllegalStateException("PNG writer unavailable");
        return output.toByteArray();
    }

    private static ValidationException invalidImage() {
        return ValidationException.forField("photo", "Choose a readable JPEG or PNG photo.");
    }
}
