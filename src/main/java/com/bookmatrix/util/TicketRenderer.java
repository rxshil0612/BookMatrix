package com.bookmatrix.util;

import com.bookmatrix.dao.TicketDao.Ticket;
import com.bookmatrix.model.Booking;
import com.bookmatrix.service.TicketService;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.qrcode.QRCodeWriter;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Locale;

public final class TicketRenderer {
    private TicketRenderer() {}

    private static BufferedImage qr(String token) throws IOException {
        try {
            var matrix = new QRCodeWriter().encode(token, BarcodeFormat.QR_CODE, 360, 360);
            var image = new BufferedImage(360,360,BufferedImage.TYPE_INT_RGB);
            for (int x=0; x<360; x++) for (int y=0; y<360; y++)
                image.setRGB(x,y,matrix.get(x,y) ? 0 : 0xffffff);
            return image;
        } catch (WriterException e) {
            throw new IOException("Cannot generate this entry code.",e);
        }
    }

    public static String png(String token) throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(qr(token),"png",out);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
    }

    public static byte[] pdf(TicketService.Passes passes) throws IOException {
        try (var doc = new PDDocument(); var out = new ByteArrayOutputStream()) {
            for (Ticket ticket : passes.tickets()) {
                var page = new PDPage(new PDRectangle(600,310));
                doc.addPage(page);
                var image = LosslessFactory.createFromImage(doc, card(passes.booking(),ticket));
                try (var stream = new PDPageContentStream(doc,page)) {
                    stream.drawImage(image,0,0,600,310);
                }
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    private static BufferedImage card(Booking b, Ticket t) throws IOException {
        var image = new BufferedImage(1200,620,BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setColor(Color.WHITE);
            g.fillRect(0,0,1200,620);
            g.setColor(new Color(0x2649cb));
            g.fillRect(0,0,1200,96);
            g.setColor(Color.WHITE);
            g.setFont(new Font("SansSerif",Font.BOLD,36));
            g.drawString("BookMatrix",48,62);
            g.drawString("Ticket " + t.number() + " of " + b.getQuantity(),910,62);
            g.setColor(new Color(0x172037));
            line(g,b.getEventTitle(),190,46);
            line(g,b.getEventStartsAt().format(DateTimeFormatter.ofPattern("EEE, d MMM yyyy  ·  h:mm a", Locale.ENGLISH)),268,32);
            line(g,b.getVenueName()+", "+b.getCity(),327,30);
            line(g, b.getSeatLabels()==null ? "General admission" : "Seat "+TicketService.seat(b,t.number()),420,38);
            line(g,"Booking  "+b.getReference(),478,27);
            g.drawImage(qr(t.token()),800,126,null);
            g.setFont(new Font("Monospaced", Font.PLAIN,20));
            g.drawString(t.token(),755,512);
            g.setColor(new Color(0x475569));
            line(g,t.checkedAt()==null ? "Show this code at entry. Each code admits one person." : "Already checked in",575,23);
            return image;
        } finally { g.dispose(); }
    }

    private static void line(Graphics2D g, String value, int y, int size) {
        g.setFont(new Font("SansSerif",size > 35 ? Font.BOLD : Font.PLAIN,size));
        while (g.getFontMetrics().stringWidth(value)>710 && size>21)
            g.setFont(g.getFont().deriveFont((float)--size));
        if (g.getFontMetrics().stringWidth(value)>710) {
            while (g.getFontMetrics().stringWidth(value)>675) value=value.substring(0,value.length()-1);
            value+="...";
        }
        g.drawString(value,48,y);
    }
}
