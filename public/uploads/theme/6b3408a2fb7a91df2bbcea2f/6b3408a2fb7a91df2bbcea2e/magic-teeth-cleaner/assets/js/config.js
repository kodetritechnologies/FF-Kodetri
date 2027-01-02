/**
 * Central Configuration & DB Hydration for Magic Teeth Cleaner
 * -----------------------------------------------------------------
 * Merges static theme defaults with live MongoDB payload injected into
 * window.__THEME_DATA__ (Products, Custom Fields, Module Records, FAQ, Site).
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

  var DEFAULT_CATALOG = [
    {
      id: "magic-teeth-cleaner-2ml",
      productId: "",
      variantId: "",
      sku: "MTC-2ML-P1",
      shortLabel: "Pack of 1",
      name: "Magic Teeth Cleaner – 2ml (Pack of 1)",
      fullName: "Magic Teeth Cleaner – 2ml (1 Bottle + Brush)",
      subtitle: "1 × 2ml Glass Bottle + Bamboo Brush",
      size: "2ml",
      netWtLabel: "NET WT. 2 ml (+ Bamboo Brush)",
      badge: "Starter Pack",
      price: 999,
      mrp: 999,
      image: assetUrl("images/bottle-main.webp"),
      tagline: "Whiter Teeth • Fresher Breath • Better Smile",
      shortDescription:
        "Sealed 2ml glass bottle of Magic Teeth Cleaner paired with an engraved Bamboo Toothbrush. Ideal for gentle daily oral care and stain control.",
      description:
        "Magic Teeth Cleaner (2ml) is a concentrated gentle dental-care solution in a clear glass bottle paired with 1 engraved Bamboo Toothbrush. Crafted to support everyday smile care, it helps lift daily surface stains and promotes lasting fresh breath."
    },
    {
      id: "magic-teeth-cleaner-2ml-combo-2",
      productId: "",
      variantId: "",
      sku: "MTC-2ML-P2",
      shortLabel: "Combo of 2",
      name: "Magic Teeth Cleaner – 2ml Combo of 2",
      fullName: "Magic Teeth Cleaner – 2ml Combo of 2 (+ Brush)",
      subtitle: "2 × 2ml Bottles + Bamboo Brush",
      size: "2 × 2ml",
      netWtLabel: "2 × 2 ml Bottles (+ Bamboo Brush)",
      badge: "Save ₹199",
      price: 1799,
      mrp: 1998,
      image: assetUrl("images/combo-2-pack.webp"),
      tagline: "Whiter Teeth • Fresher Breath • Better Smile",
      shortDescription:
        "Two sealed 2ml Magic Teeth Cleaner bottles bundled with a Bamboo Toothbrush at ₹1,799 — save ₹199 on the combo.",
      description:
        "Combo Pack of 2 sealed 2ml Magic Teeth Cleaner glass bottles with 1 engraved Bamboo Toothbrush. Great for couples or multi-month daily oral-care continuity with ₹199 instant combo savings."
    },
    {
      id: "magic-teeth-cleaner-2ml-combo-3",
      productId: "",
      variantId: "",
      sku: "MTC-2ML-P3",
      shortLabel: "Combo of 3",
      name: "Magic Teeth Cleaner – 2ml Combo of 3",
      fullName: "Magic Teeth Cleaner – 2ml Combo of 3 (+ Brush)",
      subtitle: "3 × 2ml Bottles + Bamboo Brush",
      size: "3 × 2ml",
      netWtLabel: "3 × 2 ml Bottles (+ Bamboo Brush)",
      badge: "Best Value",
      price: 2499,
      mrp: 2997,
      image: assetUrl("images/combo-3-pack.webp"),
      tagline: "Whiter Teeth • Fresher Breath • Better Smile",
      shortDescription:
        "Three sealed 2ml Magic Teeth Cleaner bottles bundled with a Bamboo Toothbrush at ₹2,499 — save ₹498 (Best Value Family Combo).",
      description:
        "Family Value Combo of 3 sealed 2ml Magic Teeth Cleaner glass bottles plus 1 engraved Bamboo Toothbrush at ₹2,499 — enjoy ₹498 savings compared to buying single bottles."
    },
    {
      id: "magic-teeth-cleaner-bamboo-brush",
      productId: "",
      variantId: "",
      sku: "MTC-BRUSH-001",
      shortLabel: "Brush Only",
      name: "Magic Teeth Cleaner Bamboo Toothbrush",
      fullName: "Magic Teeth Cleaner Bamboo Toothbrush (Only)",
      subtitle: "1 × Engraved Bamboo Toothbrush",
      size: "1 Brush",
      netWtLabel: "Bamboo Toothbrush Only",
      badge: "₹199 Only",
      price: 199,
      mrp: 199,
      image: assetUrl("images/bamboo-brush.webp"),
      tagline: "Eco-Friendly Soft Bristles • Ergonomic Bamboo Grip",
      shortDescription:
        "Dedicated Magic Teeth Cleaner engraved bamboo toothbrush with gentle charcoal-infused soft bristles — perfect as an extra brush or standalone essential.",
      description:
        "Ergonomic natural bamboo toothbrush featuring soft dual-tone bristles and custom 'Magic Teeth Cleaner' handle engraving. Suitable as a gentle daily brush or family replacement brush."
    }
  ];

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

    activePackId: DEFAULT_CATALOG[0].id,
    catalog: DEFAULT_CATALOG.map(function (p) { return Object.assign({}, p); }),

    product: {
      id: DEFAULT_CATALOG[0].id,
      productId: "",
      variantId: "",
      sku: DEFAULT_CATALOG[0].sku,
      name: "Magic Teeth Cleaner",
      fullName: DEFAULT_CATALOG[0].fullName,
      tagline: DEFAULT_CATALOG[0].tagline,
      size: "2ml",
      netWtLabel: "NET WT. 2 ml",
      price: 999,
      mrp: 999,
      currencySymbol: "₹",
      currencyCode: "INR",
      shortDescription: DEFAULT_CATALOG[0].shortDescription,
      description: DEFAULT_CATALOG[0].description,
      labelFormulaStatement: "100% Natural Formula (as printed on product packaging)",
      images: {
        bottleMain: assetUrl("images/bottle-main.webp"),
        combo2Pack: assetUrl("images/combo-2-pack.webp"),
        combo3Pack: assetUrl("images/combo-3-pack.webp"),
        bambooBrush: assetUrl("images/bamboo-brush.webp"),
        boxPackaging: assetUrl("images/box-packaging.webp"),
        bottleLabelDetail: assetUrl("images/bottle-label-detail.webp"),
        boxSidePanel: assetUrl("images/box-side-panel.webp"),
        companyLogo: assetUrl("images/alpha-lifestyle-logo.webp")
      },
      gallery: [
        { src: assetUrl("images/bottle-main.webp"), alt: "Magic Teeth Cleaner 2ml Bottle + Bamboo Brush (₹999)" },
        { src: assetUrl("images/combo-2-pack.webp"), alt: "Magic Teeth Cleaner 2ml Combo of 2 + Brush (₹1,799)" },
        { src: assetUrl("images/combo-3-pack.webp"), alt: "Magic Teeth Cleaner 2ml Combo of 3 + Brush (₹2,499)" },
        { src: assetUrl("images/bamboo-brush.webp"), alt: "Magic Teeth Cleaner Bamboo Toothbrush Only (₹199)" },
        { src: assetUrl("images/box-packaging.webp"), alt: "Magic Teeth Cleaner 2ml Retail Box Packaging (MRP ₹999)" },
        { src: assetUrl("images/bottle-label-detail.webp"), alt: "Magic Teeth Cleaner Bottle Label Close-up" }
      ],
      verifiedIngredients: {
        isVerified: false,
        note: "Packaging indicates '100% Natural Formula'. Detailed verified ingredient listing will appear here once finalized manufacturer ingredient documentation is added in Product Custom Fields.",
        items: []
      },
      verifiedDirections: {
        isVerified: false,
        labelGuidance: "Safe & Gentle — For daily use (printed on packaging).",
        note: "Always follow the verified usage instructions printed on your delivered Magic Teeth Cleaner 2ml packaging or insert. Need assistance before ordering? Reach out to our customer care team via WhatsApp or phone.",
        steps: []
      }
    },

    getPack: function (packId) {
      var list = SITE_CONFIG.catalog || [];
      if (packId) {
        var hit = list.find(function (p) { return p.id === packId; });
        if (hit) return hit;
      }
      var activeHit = list.find(function (p) { return p.id === SITE_CONFIG.activePackId; });
      return activeHit || list[0] || SITE_CONFIG.product;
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
        description: "Magic Teeth Cleaner – 2ml",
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
            "Sample placeholder review: Really appreciate the compact 2ml glass bottle packaging, matching bamboo brush, and gentle daily experience without harsh aftertaste."
        },
        {
          id: "sample-2",
          name: "Priya M.",
          location: "Pune, MH",
          badge: "Sample Review Placeholder",
          rating: 5,
          title: "Great Value in the Combo Pack",
          quote:
            "Sample placeholder review: Breath feels noticeably fresher and ordering the 2-bottle combo through checkout was quick and transparent."
        },
        {
          id: "sample-3",
          name: "Rohan K.",
          location: "Jaipur, RJ",
          badge: "Sample Review Placeholder",
          rating: 5,
          title: "Well Packaged & Soft Bamboo Brush",
          quote:
            "Sample placeholder review: Neat 2ml bottle packaging with the engraved bamboo brush and helpful customer care when checking delivery timelines."
        }
      ]
    },

    faqs: [
      {
        question: "What is Magic Teeth Cleaner and what size does it come in?",
        answer:
          "Magic Teeth Cleaner is a concentrated everyday oral-care liquid formula designed for gentle daily use to help remove surface stains and support fresh breath. Each bottle contains 2ml (NET WT. 2 ml) in sealed retail box packaging priced at ₹999 (includes 1 bamboo toothbrush)."
      },
      {
        question: "What combo packs and bamboo toothbrush options are available?",
        answer:
          "You can choose from Pack of 1 (2ml bottle + brush) at ₹999, Combo of 2 (two 2ml bottles + brush) at ₹1,799 (Save ₹199), Combo of 3 (three 2ml bottles + brush) at ₹2,499 (Save ₹498), or the engraved Magic Teeth Cleaner Bamboo Toothbrush alone for ₹199."
      },
      {
        question: "Is Magic Teeth Cleaner designed for daily use?",
        answer:
          "Yes. As indicated on the official product packaging ('Safe & Gentle — For daily use'), it is intended to complement a gentle daily oral-care routine. Always follow the manufacturer instructions printed on your product package."
      },
      {
        question: "How can I place an order for Magic Teeth Cleaner?",
        answer:
          "Select your preferred pack (1-bottle ₹999, 2-bottle combo ₹1,799, 3-bottle combo ₹2,499, or Bamboo Brush ₹199), add it to your cart to complete checkout, click 'Buy Now' for instant checkout, or order on WhatsApp (+91 83052 23355)."
      },
      {
        question: "Are online payments like Razorpay supported?",
        answer:
          "Cash on Delivery and WhatsApp-assisted UPI/order confirmation are ready immediately, and the checkout architecture supports Razorpay, PhonePe, or Stripe whenever enabled in Website Admin."
      },
      {
        question: "Where can I view detailed ingredients and usage instructions?",
        answer:
          "Verified product details appear on the Product page and on the physical retail packaging. Only verified manufacturer-provided ingredients and usage directions are published on our site. Contact our support team at +91 83052 23355 with any product questions."
      }
    ]
  };

  function hydratePackFromDb(targetPack, prod) {
    if (!prod) return;
    var cf = prod.customFields && typeof prod.customFields === "object" ? prod.customFields : {};
    if (prod.id) targetPack.productId = String(prod.id);
    if (prod.slug) targetPack.id = String(prod.slug);
    if (Array.isArray(prod.variants) && prod.variants.length > 0) {
      targetPack.variantId = String(prod.variants[0].id || "");
      if (Number(prod.variants[0].price) > 0) targetPack.price = Number(prod.variants[0].price);
      if (Number(prod.variants[0].mrp) > 0) targetPack.mrp = Number(prod.variants[0].mrp);
      if (prod.variants[0].sku) targetPack.sku = String(prod.variants[0].sku);
    }
    if (Number(prod.priceMin) > 0) targetPack.price = Number(prod.priceMin);
    if (Number(prod.mrp) > 0) targetPack.mrp = Number(prod.mrp);
    if (targetPack.mrp < targetPack.price) targetPack.mrp = targetPack.price;
    if (prod.name) targetPack.fullName = String(prod.name);
    if (cf.short_label) targetPack.shortLabel = String(cf.short_label);
    if (cf.pack_subtitle) targetPack.subtitle = String(cf.pack_subtitle);
    if (cf.pack_badge) targetPack.badge = String(cf.pack_badge);
    if (cf.net_weight) {
      targetPack.size = String(cf.net_weight);
      targetPack.netWtLabel = String(cf.net_wt_label || ("NET WT. " + cf.net_weight));
    }
    if (cf.sku) targetPack.sku = String(cf.sku);
    if (cf.tagline) targetPack.tagline = String(cf.tagline);
    if (prod.shortDescription) targetPack.shortDescription = String(prod.shortDescription);
    if (prod.description) targetPack.description = String(prod.description);
    if (prod.image) targetPack.image = assetUrl(String(prod.image));
  }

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
      // Merge DB products into catalog preserving the 4 curated slots (plus any extra DB products added in Admin)
      var matchedDbIds = {};
      SITE_CONFIG.catalog.forEach(function (slot, slotIdx) {
        var match =
          td.products.find(function (p) {
            return p && p.slug === slot.id;
          }) || (slotIdx === 0 ? td.products[0] : null);
        if (match) {
          matchedDbIds[String(match.id || match.slug)] = true;
          hydratePackFromDb(slot, match);
        }
      });

      td.products.forEach(function (p) {
        if (!p) return;
        var key = String(p.id || p.slug);
        if (matchedDbIds[key]) return;
        var extra = {
          id: String(p.slug || key),
          productId: String(p.id || ""),
          variantId: Array.isArray(p.variants) && p.variants[0] ? String(p.variants[0].id || "") : "",
          sku: (p.variants && p.variants[0] && p.variants[0].sku) || "",
          shortLabel: String(p.name || "Product"),
          name: String(p.name || "Product"),
          fullName: String(p.name || "Product"),
          subtitle: String(p.shortDescription || ""),
          size: "2ml",
          netWtLabel: "2ml Pack",
          badge: "",
          price: Number(p.priceMin) || 0,
          mrp: Number(p.mrp) || Number(p.priceMin) || 0,
          image: p.image ? assetUrl(String(p.image)) : SITE_CONFIG.product.images.bottleMain,
          tagline: SITE_CONFIG.brand.marketingLine,
          shortDescription: String(p.shortDescription || ""),
          description: String(p.description || "")
        };
        hydratePackFromDb(extra, p);
        SITE_CONFIG.catalog.push(extra);
      });

      var primaryProd =
        td.products.find(function (p) { return p && p.slug === "magic-teeth-cleaner-2ml"; }) ||
        td.products[0];

      if (primaryProd) {
        var cf = primaryProd.customFields && typeof primaryProd.customFields === "object" ? primaryProd.customFields : {};
        var firstPack = SITE_CONFIG.catalog[0];
        if (firstPack) {
          SITE_CONFIG.product.id = firstPack.id;
          SITE_CONFIG.product.productId = firstPack.productId;
          SITE_CONFIG.product.variantId = firstPack.variantId;
          SITE_CONFIG.product.sku = firstPack.sku;
          SITE_CONFIG.product.fullName = firstPack.fullName;
          SITE_CONFIG.product.tagline = firstPack.tagline;
          SITE_CONFIG.product.size = firstPack.size;
          SITE_CONFIG.product.netWtLabel = firstPack.netWtLabel;
          SITE_CONFIG.product.price = firstPack.price;
          SITE_CONFIG.product.mrp = firstPack.mrp;
          SITE_CONFIG.product.shortDescription = firstPack.shortDescription;
          SITE_CONFIG.product.description = firstPack.description;
          SITE_CONFIG.product.images.bottleMain = firstPack.image;
        }
        if (cf.formula_statement) SITE_CONFIG.product.labelFormulaStatement = String(cf.formula_statement);

        if (Array.isArray(primaryProd.gallery) && primaryProd.gallery.length > 0) {
          var cleanGallery = primaryProd.gallery.filter(Boolean).map(function (src, i) {
            return {
              src: assetUrl(String(src)),
              alt: "Magic Teeth Cleaner — View " + (i + 1)
            };
          });
          if (cleanGallery.length > 0) {
            SITE_CONFIG.product.gallery = cleanGallery;
            if (cleanGallery[1]) SITE_CONFIG.product.images.boxPackaging = cleanGallery[1].src;
            if (cleanGallery[2]) SITE_CONFIG.product.images.combo2Pack = cleanGallery[2].src;
            if (cleanGallery[3]) SITE_CONFIG.product.images.combo3Pack = cleanGallery[3].src;
            if (cleanGallery[4]) SITE_CONFIG.product.images.bambooBrush = cleanGallery[4].src;
            if (cleanGallery[5]) SITE_CONFIG.product.images.bottleLabelDetail = cleanGallery[5].src;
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
