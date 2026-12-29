import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/products/", "/redeem", "/orders"],
        disallow: ["/admin", "/admin/", "/api/", "/login"],
      },
    ],
  };
}
