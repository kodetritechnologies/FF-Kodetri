/**
 * Central Configuration & DB Hydration for Magic Teeth Cleaner
 * -----------------------------------------------------------------
 * Merges static theme defaults with live MongoDB payload injected into
 * window.__THEME_DATA__ (Product, Custom Fields, Module Records, FAQ, Site).
 */
(function (global) {
  "use strict";

  var currentScript =
    document.currentScript ||
    document.querySelector('script[src*="assets/js/config"]') ||
    document.querySelector('script[src*="assets/js/"]');
  var scriptSrc = (currentScript && currentScript.src) || "";
  var baseMatch = /^(.*?\/assets\/)js\//i.exec(scriptSrc);
  var ASSET_BASE = baseMatch ? baseMatch[1] : "/theme/assets/";

  function assetUrl(rel) {
    if (!rel || typeof rel !== "string") return rel;
    if (/^(https?:|data:|blob:|\/)/i.test(rel)) return rel;
    return ASSET_BASE + rel.replace(/^(\.\/)+/, "").replace(/^assets\//, "");
  }

  function cleanDigits(raw) {
    return String(raw || "").replace(/[^\d]/g, "");
  }

  function splitAddress(full) {
    var str = String(full || "").trim();
    if (!str) return { line1: "", line2: "" };
    var idx = str.lastIndexOf(",");
    if (idx > 8) {
      return {
        line1: str.slice(0, idx).trim(),
        line2: str.slice(idx + 1).trim()
      };
    }
    return { line1: str, line2: "" };
  }

  var SITE_CONFIG = {
    assetUrl: assetUrl,

    brand: {
      name: "Magic Teeth Cleaner",
      shortName: "Magic Teeth Cleaner",
      tagline: "A Cleaner Smile Every Day",
      marketingLine: "Whiter Teeth • Fresher Breath • Better Smile",
      companyName: "Alpha Lifestyle",
      companyTagline: "Live Healthy • Live Better",
      companySubTagline: "Together for a Healthier Tomorrow",
      websiteDisplay: "www.magicteethcleaner.com"
    },

    store: {
      enabled: false
    },

    product: {
      id: "magic-teeth-cleaner-50ml",
      variantId: "",
      sku: "MTC-50ML-001",
      name: "Magic Teeth Cleaner",
      fullName: "Magic Teeth Cleaner – 50ml",
      tagline: "Whiter Teeth • Fresher Breath • Better Smile",
      size: "50ml",
      netWtLabel: "NET WT. 50 ml",
      price: 999,
      mrp: 999,
      currencySymbol: "₹",
      currencyCode: "INR",
      shortDescription: "",
      description: "",
      labelFormulaStatement: "100% Natural Formula (as printed on product packaging)",
      images: {
        bottleMain: assetUrl("images/bottle-main.webp"),
        boxPackaging: assetUrl("images/box-packaging.webp"),
        bottleLabelDetail: assetUrl("images/bottle-label-detail.webp"),
        boxSidePanel: assetUrl("images/box-side-panel.webp"),
        companyLogo: assetUrl("images/alpha-lifestyle-logo.webp")
      },
      gallery: [
        { src: assetUrl("images/bottle-main.webp"), alt: "Magic Teeth Cleaner 50ml Glass Bottle" },
        { src: assetUrl("images/box-packaging.webp"), alt: "Magic Teeth Cleaner 50ml Retail Box Packaging" },
        { src: assetUrl("images/bottle-label-detail.webp"), alt: "Magic Teeth Cleaner Bottle Label Close-up" },
        { src: assetUrl("images/box-side-panel.webp"), alt: "Magic Teeth Cleaner Packaging Feature Panel" }
      ],
      verifiedIngredients: {
        isVerified: false,
        note: "Packaging indicates '100% Natural Formula'. Detailed verified ingredient listing will appear here once finalized manufacturer ingredient documentation is added in Product Custom Fields.",
        items: []
      },
      verifiedDirections: {
        isVerified: false,
        labelGuidance: "Safe & Gentle — For daily use (printed on packaging).",
        note: "Always follow the verified usage instructions printed on your delivered Magic Teeth Cleaner 50ml packaging or insert. Need assistance before ordering? Reach out to our customer care team via WhatsApp or phone.",
        steps: []
      }
    },

    shipping: {
      standardFee: 0,
      freeShippingLabel: "Complimentary Standard Delivery across India",
      estimatedDispatch: "Dispatched within 24–48 business hours"
    },

    contact: {
      contactPerson: "Manish Patidar",
      phoneDisplay: "+91 83052 23355",
      phoneRaw: "918305223355",
      whatsappNumber: "918305223355",
      whatsappDisplay: "+91 83052 23355",
      email: "support@magicteethcleaner.example",
      emailIsPlaceholder: true,
      addressLine1: "301 Amar Tower, Infront of Sayaji Hotel",
      addressLine2: "Indore – 452010, Madhya Pradesh, India",
      addressFull: "301 Amar Tower, Infront of Sayaji Hotel, Indore – 452010",
      addressIsPlaceholder: false,
      supportHours: "Monday – Saturday, 10:00 AM – 7:00 PM IST",
      googleMapsEmbedUrl:
        "https://maps.google.com/maps?q=Amar%20Tower%2C%20Sayaji%20Hotel%2C%20Indore%20452010&t=&z=16&ie=UTF8&iwloc=&output=embed",
      googleMapsLinkUrl:
        "https://www.google.com/maps/search/?api=1&query=Amar+Tower+Sayaji+Hotel+Indore+452010"
    },

    payment: {
      codEnabled: true,
      whatsappOrderEnabled: true,
      razorpay: {
        enabled: false,
        keyId: "rzp_test_CONFIGURE_YOUR_KEY_ID",
        merchantName: "Magic Teeth Cleaner | Alpha Lifestyle",
        description: "Magic Teeth Cleaner – 50ml",
        themeColor: "#092D87"
      }
    },

    testimonials: {
      isSampleData: true,
      disclaimer:
        "Sample Preview Layout: These cards demonstrate the customer feedback section layout using clearly marked placeholder entries until verified buyer reviews are published.",
      items: [
        {
          id: "sample-1",
          name: "Aarav S.",
          location: "Indore, MP",
          badge: "Sample Review Placeholder",
          rating: 5,
          title: "Clean & Refreshing Daily Feel",
          quote:
            "Sample placeholder review: Really appreciate the clean 50ml glass bottle packaging and gentle daily experience without harsh aftertaste."
        },
        {
          id: "sample-2",
          name: "Priya M.",
          location: "Pune, MH",
          badge: "Sample Review Placeholder",
          rating: 5,
          title: "Easy Addition to Morning Routine",
          quote:
            "Sample placeholder review: Breath feels noticeably fresher and ordering directly through WhatsApp support was quick and transparent."
        },
        {
          id: "sample-3",
          name: "Rohan K.",
          location: "Jaipur, RJ",
          badge: "Sample Review Placeholder",
          rating: 5,
          title: "Well Packaged & Simple to Use",
          quote:
            "Sample placeholder review: Neat packaging with clear branding and helpful customer care when checking delivery timelines."
        }
      ]
    },

    faqs: [
      {
        question: "What is Magic Teeth Cleaner and what size does it come in?",
        answer:
          "Magic Teeth Cleaner is an everyday oral-care liquid formula designed for gentle daily use to help remove surface stains and support fresh breath. Each bottle contains 50ml (NET WT. 50 ml) in sealed retail box packaging priced at MRP ₹999."
      },
      {
        question: "Is Magic Teeth Cleaner designed for daily use?",
        answer:
          "Yes. As indicated on the official product packaging ('Safe & Gentle — For daily use'), it is intended to complement a gentle daily oral-care routine. Always follow the manufacturer instructions printed on your product package."
      },
      {
        question: "How can I place an order for Magic Teeth Cleaner?",
        answer:
          "You can add the 50ml pack directly to your shopping cart on this website and complete checkout, use the 'Buy Now' button for immediate checkout, or click 'Order on WhatsApp' to send a pre-filled order message straight to our official support desk (+91 83052 23355)."
      },
      {
        question: "Are online payments like Razorpay supported?",
        answer:
          "Cash on Delivery and WhatsApp-assisted UPI/order confirmation are ready immediately, and the checkout architecture is pre-configured for Razorpay online payments whenever your merchant key is activated."
      },
      {
        question: "Where can I view detailed ingredients and usage instructions?",
        answer:
          "Verified product details appear on the Product page and on the physical retail packaging. Only verified manufacturer-provided ingredients and usage directions are published on our site. Feel free to contact our support team at +91 83052 23355 if you have product questions before ordering."
      }
    ]
  };

  function hydrateFromThemeData() {
    var td = global.__THEME_DATA__;
    if (!td || typeof td !== "object") return;

    if (td.site) {
      if (td.site.type === "ecommerce") {
        SITE_CONFIG.store.enabled = true;
      }
      if (td.site.currency) {
        if (td.site.currency.symbol) SITE_CONFIG.product.currencySymbol = String(td.site.currency.symbol);
        if (td.site.currency.code) SITE_CONFIG.product.currencyCode = String(td.site.currency.code);
      }
    }

    if (Array.isArray(td.products) && td.products.length > 0) {
      var prod =
        td.products.find(function (p) {
          return p && p.slug === "magic-teeth-cleaner-50ml";
        }) || td.products[0];

      if (prod) {
        var cf = prod.customFields && typeof prod.customFields === "object" ? prod.customFields : {};
        if (prod.id) SITE_CONFIG.product.productId = String(prod.id);
        if (prod.slug) SITE_CONFIG.product.id = String(prod.slug);
        if (Array.isArray(prod.variants) && prod.variants.length > 0) {
          SITE_CONFIG.product.variantId = String(prod.variants[0].id || "");
          if (Number(prod.variants[0].price) > 0) {
            SITE_CONFIG.product.price = Number(prod.variants[0].price);
          }
          if (Number(prod.variants[0].mrp) > 0) {
            SITE_CONFIG.product.mrp = Number(prod.variants[0].mrp);
          }
        }
        if (prod.name) {
          SITE_CONFIG.product.name = String(prod.name);
          SITE_CONFIG.product.fullName = String(prod.name);
        }
        if (cf.full_name) SITE_CONFIG.product.fullName = String(cf.full_name);
        if (cf.tagline) SITE_CONFIG.product.tagline = String(cf.tagline);
        if (cf.net_weight) {
          SITE_CONFIG.product.size = String(cf.net_weight);
          SITE_CONFIG.product.netWtLabel = "NET WT. " + String(cf.net_weight);
        }
        if (cf.sku) SITE_CONFIG.product.sku = String(cf.sku);
        if (Number(prod.priceMin) > 0) {
          SITE_CONFIG.product.price = Number(prod.priceMin);
        }
        if (Number(prod.mrp) > 0) {
          SITE_CONFIG.product.mrp = Number(prod.mrp);
        } else {
          SITE_CONFIG.product.mrp = SITE_CONFIG.product.price;
        }
        if (prod.shortDescription) SITE_CONFIG.product.shortDescription = String(prod.shortDescription);
        if (prod.description) SITE_CONFIG.product.description = String(prod.description);
        if (cf.formula_statement) SITE_CONFIG.product.labelFormulaStatement = String(cf.formula_statement);

        if (prod.image) {
          SITE_CONFIG.product.images.bottleMain = assetUrl(String(prod.image));
        }

        if (Array.isArray(prod.gallery) && prod.gallery.length > 0) {
          var cleanGallery = prod.gallery.filter(Boolean).map(function (src, i) {
            return {
              src: assetUrl(String(src)),
              alt: (SITE_CONFIG.product.fullName || "Product") + " — View " + (i + 1)
            };
          });
          if (cleanGallery.length > 0) {
            SITE_CONFIG.product.gallery = cleanGallery;
            if (!prod.image) SITE_CONFIG.product.images.bottleMain = cleanGallery[0].src;
            if (cleanGallery[1]) SITE_CONFIG.product.images.boxPackaging = cleanGallery[1].src;
            if (cleanGallery[2]) SITE_CONFIG.product.images.bottleLabelDetail = cleanGallery[2].src;
            if (cleanGallery[3]) SITE_CONFIG.product.images.boxSidePanel = cleanGallery[3].src;
          }
        }

        if (cf.verified_ingredients) {
          var ingLines = String(cf.verified_ingredients)
            .split(/\r?\n/)
            .map(function (s) { return s.trim(); })
            .filter(Boolean);
          if (ingLines.length > 0) {
            SITE_CONFIG.product.verifiedIngredients.items = ingLines;
            SITE_CONFIG.product.verifiedIngredients.isVerified = true;
          }
        }
        if (cf.verified_ingredients_note) {
          SITE_CONFIG.product.verifiedIngredients.note = String(cf.verified_ingredients_note);
        }

        if (cf.verified_directions) {
          var dirLines = String(cf.verified_directions)
            .split(/\r?\n/)
            .map(function (s) { return s.trim(); })
            .filter(Boolean);
          if (dirLines.length > 0) {
            SITE_CONFIG.product.verifiedDirections.steps = dirLines;
            SITE_CONFIG.product.verifiedDirections.isVerified = true;
          }
        }
        if (cf.directions_label_guidance) {
          SITE_CONFIG.product.verifiedDirections.labelGuidance = String(cf.directions_label_guidance);
        }
        if (cf.verified_directions_note) {
          SITE_CONFIG.product.verifiedDirections.note = String(cf.verified_directions_note);
        }

        if (cf.contact_person) SITE_CONFIG.contact.contactPerson = String(cf.contact_person);
        if (cf.support_phone) {
          SITE_CONFIG.contact.phoneDisplay = String(cf.support_phone);
          var phoneDigits = cleanDigits(cf.support_phone);
          if (phoneDigits) SITE_CONFIG.contact.phoneRaw = phoneDigits;
        }
        if (cf.whatsapp_number) {
          var waDigits = cleanDigits(cf.whatsapp_number);
          if (waDigits) {
            SITE_CONFIG.contact.whatsappNumber = waDigits;
            SITE_CONFIG.contact.whatsappDisplay = String(cf.support_phone || ("+" + waDigits));
          }
        }
        if (cf.support_email) {
          SITE_CONFIG.contact.email = String(cf.support_email);
          SITE_CONFIG.contact.emailIsPlaceholder = /example$/i.test(SITE_CONFIG.contact.email);
        }
        if (cf.support_address) {
          SITE_CONFIG.contact.addressFull = String(cf.support_address);
          var parts = splitAddress(cf.support_address);
          SITE_CONFIG.contact.addressLine1 = parts.line1 || SITE_CONFIG.contact.addressLine1;
          SITE_CONFIG.contact.addressLine2 = parts.line2 || SITE_CONFIG.contact.addressLine2;
        }
        if (cf.support_hours) SITE_CONFIG.contact.supportHours = String(cf.support_hours);
        if (cf.google_maps_embed_url) SITE_CONFIG.contact.googleMapsEmbedUrl = String(cf.google_maps_embed_url);
        if (cf.google_maps_link_url) SITE_CONFIG.contact.googleMapsLinkUrl = String(cf.google_maps_link_url);

        if (cf.razorpay_key_id && !/^rzp_test_CONFIGURE/i.test(String(cf.razorpay_key_id))) {
          SITE_CONFIG.payment.razorpay.keyId = String(cf.razorpay_key_id);
          SITE_CONFIG.payment.razorpay.enabled = true;
        }
      }
    }

    var faqGroup = td.faqs && td.faqs["magic-teeth-qa"];
    var faqItems = Array.isArray(faqGroup) ? faqGroup : faqGroup && Array.isArray(faqGroup.items) ? faqGroup.items : [];
    if (faqItems.length > 0) {
      SITE_CONFIG.faqs = faqItems.map(function (f) {
        return {
          question: String((f && (f.question || f.ques)) || ""),
          answer: String((f && (f.answer || f.ans)) || "")
        };
      });
    }

    if (td.modules && Array.isArray(td.modules["mtc-testimonials"]) && td.modules["mtc-testimonials"].length > 0) {
      var mappedReviews = td.modules["mtc-testimonials"].map(function (row, i) {
        var d = row && typeof row.data === "object" ? row.data : row || {};
        return {
          id: String((row && row.slug) || "review-" + (i + 1)),
          name: String(d.author_name || "Customer"),
          location: String(d.location || ""),
          badge: String(d.badge || ""),
          rating: Number(d.rating) || 5,
          title: String(d.title || ""),
          quote: String(d.quote || "")
        };
      });
      SITE_CONFIG.testimonials.items = mappedReviews;
      SITE_CONFIG.testimonials.isSampleData = mappedReviews.some(function (r) {
        return /sample/i.test(r.badge) || /sample/i.test(r.location);
      });
    }
  }

  hydrateFromThemeData();
  global.MTCAssetUrl = assetUrl;
  global.MTCRehydrateConfig = hydrateFromThemeData;
  global.SITE_CONFIG = SITE_CONFIG;
})(window);
