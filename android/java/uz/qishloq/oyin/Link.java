// Kompyuterdagi o'yin serveri bilan ulanish. Android'ga bog'liq emas (kompyuterda ham sinaladi).
package uz.qishloq.oyin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.GeneralSecurityException;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.List;
import java.util.Map;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

public final class Link {
    public static final class Reply {
        public final int status;
        public final String type;
        public final byte[] body;

        Reply(int status, String type, byte[] body) {
            this.status = status;
            this.type = type;
            this.body = body;
        }
    }

    private final SSLSocketFactory sockets;

    /** Faqat shu kompyuterning sertifikati qabul qilinadi: boshqa hech qanday server o'tmaydi. */
    public Link(InputStream pem) throws GeneralSecurityException {
        final X509Certificate pin = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(pem);
        X509TrustManager only = new X509TrustManager() {
            public void checkServerTrusted(X509Certificate[] chain, String auth) throws CertificateException {
                if (chain.length == 0 || !chain[0].equals(pin)) throw new CertificateException("begona sertifikat");
            }

            public void checkClientTrusted(X509Certificate[] chain, String auth) throws CertificateException {
                throw new CertificateException();
            }

            public X509Certificate[] getAcceptedIssuers() {
                return new X509Certificate[] { pin };
            }
        };
        SSLContext context = SSLContext.getInstance("TLS");
        context.init(null, new TrustManager[] { only }, null);
        sockets = context.getSocketFactory();
    }

    private HttpsURLConnection open(String address, String path, int wait) throws IOException {
        HttpsURLConnection http = (HttpsURLConnection) new URL("https://" + address + path).openConnection();
        http.setSSLSocketFactory(sockets);
        // manzil (IP) o'zgarsa ham ishlaydi: ishonch yuqoridagi aniq sertifikatga asoslanadi
        http.setHostnameVerifier((host, session) -> true);
        http.setInstanceFollowRedirects(false);
        http.setConnectTimeout(4000);
        http.setReadTimeout(wait);
        return http;
    }

    /** Kirish kodi to'g'ri bo'lsa server bergan cookie, bo'lmasa null. */
    public String login(String address, String code) throws IOException {
        HttpsURLConnection http = open(address, "/?kod=" + code, 8000);
        try {
            if (http.getResponseCode() != 302) return null;
            for (Map.Entry<String, List<String>> header : http.getHeaderFields().entrySet()) {
                if (header.getKey() == null || !header.getKey().equalsIgnoreCase("Set-Cookie")) continue;
                for (String value : header.getValue()) if (value.startsWith("oyin=")) return value.split(";", 2)[0];
            }
            return null;
        } finally {
            http.disconnect();
        }
    }

    public Reply request(String address, String cookie, String method, String path, String body) throws IOException {
        HttpsURLConnection http = open(address, path, path.equals("/api/holat") ? 4000 : 60000);
        try {
            http.setRequestMethod(method);
            http.setRequestProperty("Cookie", cookie);
            if (method.equals("POST")) {
                http.setRequestProperty("Origin", "https://" + address);
                http.setRequestProperty("Content-Type", "application/json");
                http.setDoOutput(true);
                try (OutputStream out = http.getOutputStream()) {
                    out.write(body.getBytes("UTF-8"));
                }
            }
            int status = http.getResponseCode();
            try (InputStream in = status < 400 ? http.getInputStream() : http.getErrorStream()) {
                return new Reply(status, http.getContentType(), in == null ? new byte[0] : read(in));
            }
        } finally {
            http.disconnect();
        }
    }

    private static byte[] read(InputStream in) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) > 0; ) all.write(part, 0, n);
        return all.toByteArray();
    }
}
