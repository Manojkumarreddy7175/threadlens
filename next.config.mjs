export default {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/research": ["./examples/*.json"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
    ];
  },
};
