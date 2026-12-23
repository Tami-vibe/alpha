# Build from the repository root:
# docker build -f site-next/pulse-deploy/Dockerfile .
FROM golang:1.25.5-bookworm AS build
WORKDIR /src/server
COPY server/go.mod server/go.sum ./
RUN go mod download
COPY server/ ./
RUN CGO_ENABLED=0 go build -trimpath -o /out/pulse-api .

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app/server
COPY --from=build /out/pulse-api /app/server/pulse-api
# The Go market projection reads only these four allowlisted, private files.
COPY site-next/pulse/api/v1/hierarchy.json /app/site-next/pulse/api/v1/hierarchy.json
COPY site-next/src/data/pulse-italy/observations.json /app/site-next/src/data/pulse-italy/observations.json
COPY site-next/pulse/api/v1/countries/IT.json /app/site-next/pulse/api/v1/countries/IT.json
COPY site-next/pulse/api/v1/countries/US.json /app/site-next/pulse/api/v1/countries/US.json
ENV ALPHA_API_ONLY=1
EXPOSE 8080
CMD ["/app/server/pulse-api"]
