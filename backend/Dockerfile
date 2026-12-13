FROM golang:1.25-alpine AS build

WORKDIR /src
RUN apk add --no-cache ca-certificates
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/jobly-api ./cmd/api

FROM alpine:3.22
RUN apk add --no-cache ca-certificates poppler-utils antiword \
    && addgroup -S app && adduser -S -G app app \
    && mkdir -p /app/uploads/resumes \
    && chown -R app:app /app/uploads
ENV RESUME_STORAGE_DIR=/app/uploads/resumes
VOLUME ["/app/uploads/resumes"]
COPY --from=build /out/jobly-api /usr/local/bin/jobly-api
USER app
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/jobly-api"]
