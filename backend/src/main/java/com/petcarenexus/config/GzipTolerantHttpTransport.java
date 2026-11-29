package com.petcarenexus.config;

import com.google.api.client.http.HttpTransport;
import com.google.api.client.http.LowLevelHttpRequest;
import com.google.api.client.http.LowLevelHttpResponse;

import java.io.IOException;
import java.io.InputStream;
import java.io.PushbackInputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

final class GzipTolerantHttpTransport extends HttpTransport {

    private static final int GZIP_ID1 = 0x1f;
    private static final int GZIP_ID2 = 0x8b;
    private static final Method BUILD_REQUEST = findBuildRequest();

    private final HttpTransport delegate;

    GzipTolerantHttpTransport(HttpTransport delegate) {
        this.delegate = delegate;
    }

    @Override
    protected LowLevelHttpRequest buildRequest(String method, String url) throws IOException {
        LowLevelHttpRequest request = invokeBuildRequest(method, url);
        return new LowLevelHttpRequest() {
            @Override
            public void addHeader(String name, String value) throws IOException {
                request.addHeader(name, value);
            }

            @Override
            public void setTimeout(int connectTimeout, int readTimeout) throws IOException {
                request.setTimeout(connectTimeout, readTimeout);
            }

            @Override
            public void setWriteTimeout(int writeTimeout) throws IOException {
                request.setWriteTimeout(writeTimeout);
            }

            @Override
            public LowLevelHttpResponse execute() throws IOException {
                if (getContentLength() >= 0) request.setContentLength(getContentLength());
                if (getContentEncoding() != null) request.setContentEncoding(getContentEncoding());
                if (getContentType() != null) request.setContentType(getContentType());
                if (getStreamingContent() != null) request.setStreamingContent(getStreamingContent());
                return new GzipTolerantResponse(request.execute());
            }
        };
    }

    @Override
    public boolean supportsMethod(String method) throws IOException {
        return delegate.supportsMethod(method);
    }

    @Override
    public boolean isMtls() {
        return delegate.isMtls();
    }

    @Override
    public void shutdown() throws IOException {
        delegate.shutdown();
    }

    @Override
    public boolean isShutdown() {
        return delegate.isShutdown();
    }

    private LowLevelHttpRequest invokeBuildRequest(String method, String url) throws IOException {
        try {
            return (LowLevelHttpRequest) BUILD_REQUEST.invoke(delegate, method, url);
        } catch (IllegalAccessException ex) {
            throw new IOException("Unable to create delegated HTTP request", ex);
        } catch (InvocationTargetException ex) {
            Throwable cause = ex.getCause();
            if (cause instanceof IOException ioException) throw ioException;
            throw new IOException("Unable to create delegated HTTP request", cause);
        }
    }

    private static Method findBuildRequest() {
        try {
            Method method = HttpTransport.class.getDeclaredMethod("buildRequest", String.class, String.class);
            method.setAccessible(true);
            return method;
        } catch (NoSuchMethodException ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    private static final class GzipTolerantResponse extends LowLevelHttpResponse {

        private final LowLevelHttpResponse delegate;
        private PushbackInputStream content;
        private boolean contentChecked;
        private boolean gzipMagic;

        private GzipTolerantResponse(LowLevelHttpResponse delegate) {
            this.delegate = delegate;
        }

        @Override
        public InputStream getContent() throws IOException {
            checkContent();
            return content;
        }

        @Override
        public String getContentEncoding() throws IOException {
            String encoding = delegate.getContentEncoding();
            if (encoding != null && "gzip".equalsIgnoreCase(encoding.trim())) {
                checkContent();
                if (!gzipMagic) return null;
            }
            return encoding;
        }

        private void checkContent() throws IOException {
            if (contentChecked) return;
            contentChecked = true;
            InputStream responseContent = delegate.getContent();
            if (responseContent == null) return;

            content = new PushbackInputStream(responseContent, 2);
            int first = content.read();
            int second = content.read();
            if (second >= 0) content.unread(second);
            if (first >= 0) content.unread(first);
            gzipMagic = first == GZIP_ID1 && second == GZIP_ID2;
        }

        @Override
        public long getContentLength() throws IOException {
            return delegate.getContentLength();
        }

        @Override
        public String getContentType() throws IOException {
            return delegate.getContentType();
        }

        @Override
        public String getStatusLine() throws IOException {
            return delegate.getStatusLine();
        }

        @Override
        public int getStatusCode() throws IOException {
            return delegate.getStatusCode();
        }

        @Override
        public String getReasonPhrase() throws IOException {
            return delegate.getReasonPhrase();
        }

        @Override
        public int getHeaderCount() throws IOException {
            return delegate.getHeaderCount();
        }

        @Override
        public String getHeaderName(int index) throws IOException {
            return delegate.getHeaderName(index);
        }

        @Override
        public String getHeaderValue(int index) throws IOException {
            return delegate.getHeaderValue(index);
        }

        @Override
        public void disconnect() throws IOException {
            delegate.disconnect();
        }
    }
}
