package com.bookmatrix.exception;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** The request clashes with existing data, e.g. duplicate email or capacity below tickets sold. */
public class ConflictException extends BookMatrixException {

    private final String code;

    private final Map<String, String> fields;

    public ConflictException(String code, String message) {
        this(code, message, Map.of());
    }

    public ConflictException(String code, String message, Map<String, String> fields) {
        super(message);
        this.fields = Map.copyOf(fields);
        this.code = code;
    }

    public Map<String, String> fields() { return fields; }

    @Override public HttpStatus status() { return HttpStatus.CONFLICT; }
    @Override public String code() { return code; }
}
