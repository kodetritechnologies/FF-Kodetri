import 'json.dart';

class ScreenInfo {
  final String slug;
  final String name;
  final bool builtin;
  ScreenInfo.fromJson(Map<String, dynamic> j)
      : slug = asStr(j['slug']),
        name = asStr(j['name']),
        builtin = asBool(j['builtin']);
}

class ProductCard {
  final String id;
  final String name;
  final String slug;
  final String? image;
  final double priceMin;
  final double priceMax;
  final double mrp;
  final bool onSale;
  final bool inStock;
  final bool variable;
  final List<String> badges;
  final String brand;

  ProductCard.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name']),
        slug = asStr(j['slug']),
        image = asStrOrNull(j['image']),
        priceMin = asDouble(j['priceMin']),
        priceMax = asDouble(j['priceMax']),
        mrp = asDouble(j['mrp']),
        onSale = asBool(j['onSale']),
        inStock = asBool(j['inStock'], true),
        variable = asBool(j['variable']),
        badges = asList(j['badges']).map((e) => asStr(e)).where((e) => e.isNotEmpty).toList(),
        brand = asStr(j['brand']);

  static List<ProductCard> list(Object? raw) => asMapList(raw).map(ProductCard.fromJson).toList();
}

class Variant {
  final String id;
  final String name;
  final Map<String, String> options;
  final double price;
  final double mrp;
  final String sku;
  final int? stock;
  final String? image;

  Variant.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name']),
        options = asMap(j['options']).map((k, v) => MapEntry(k, asStr(v))),
        price = asDouble(j['price']),
        mrp = asDouble(j['mrp']),
        sku = asStr(j['sku']),
        stock = j['stock'] == null ? null : asInt(j['stock']),
        image = asStrOrNull(j['image']);

  bool get inStock => stock == null || stock! > 0;
}

class ProductDetail {
  final ProductCard card;
  final String shortDescription;
  final String description;
  final List<String> gallery;
  final List<({String name, List<String> values})> attributes;
  final List<Variant> variants;
  final List<({String name, String slug})> categories;
  final List<ProductCard> related;
  final bool inWishlist;

  ProductDetail.fromJson(Map<String, dynamic> j)
      : card = ProductCard.fromJson(j),
        shortDescription = asStr(j['shortDescription']),
        description = asStr(j['description']),
        gallery = asList(j['gallery']).map((e) => asStr(e)).where((e) => e.isNotEmpty).toList(),
        attributes = asMapList(j['attributes'])
            .map((a) => (name: asStr(a['name']), values: asList(a['values']).map((v) => asStr(v)).where((v) => v.isNotEmpty).toList()))
            .where((a) => a.name.isNotEmpty && a.values.isNotEmpty)
            .toList(),
        variants = asMapList(j['variants']).map(Variant.fromJson).toList(),
        categories = asMapList(j['categories']).map((c) => (name: asStr(c['name']), slug: asStr(c['slug']))).toList(),
        related = ProductCard.list(j['related']),
        inWishlist = asBool(j['inWishlist']);

  List<String> get images {
    final all = <String>[if (card.image != null) card.image!, ...gallery];
    for (final v in variants) {
      if (v.image != null) all.add(v.image!);
    }
    return all.toSet().toList();
  }
}

class CartLine {
  final String product;
  final String variant;
  final String slug;
  final String name;
  final String variantName;
  final String? image;
  final int quantity;
  final double unitPrice;
  final double mrp;
  final double total;
  final int? stock;

  CartLine.fromJson(Map<String, dynamic> j)
      : product = asStr(j['product']),
        variant = asStr(j['variant']),
        slug = asStr(j['slug']),
        name = asStr(j['name']),
        variantName = asStr(j['variantName']),
        image = asStrOrNull(j['image']),
        quantity = asInt(j['quantity'], 1),
        unitPrice = asDouble(j['unitPrice']),
        mrp = asDouble(j['mrp']),
        total = asDouble(j['total']),
        stock = j['stock'] == null ? null : asInt(j['stock']);
}

class CartView {
  final List<CartLine> lines;
  final int count;
  final double subtotal;
  final double savings;
  final String coupon;
  final double discount;
  final String couponLabel;
  final String couponMessage;
  final List<String> notices;
  final String symbol;

  CartView.fromJson(Map<String, dynamic> j)
      : lines = asMapList(j['lines']).map(CartLine.fromJson).toList(),
        count = asInt(j['count']),
        subtotal = asDouble(j['subtotal']),
        savings = asDouble(j['savings']),
        coupon = asStr(j['coupon']),
        discount = asDouble(j['discount']),
        couponLabel = asStr(j['couponLabel']),
        couponMessage = asStr(j['couponMessage']),
        notices = asList(j['notices']).map((e) => asStr(e)).where((e) => e.isNotEmpty).toList(),
        symbol = asStr(asMap(j['currency'])['symbol']);
}

class Address {
  final String id;
  final String name;
  final String phone;
  final String line1;
  final String landmark;
  final String city;
  final String state;
  final String stateId;
  final String country;
  final String countryId;
  final String pincode;
  final String type;
  final bool isDefault;

  Address.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name']),
        phone = asStr(j['phone']),
        line1 = asStr(j['line1']),
        landmark = asStr(j['landmark']),
        city = asStr(j['city']),
        state = asStr(j['state']),
        stateId = asStr(j['state_id']),
        country = asStr(j['country']),
        countryId = asStr(j['country_id']),
        pincode = asStr(j['pincode']),
        type = asStr(j['type'], 'both'),
        isDefault = asBool(j['is_default']);

  String get summary => [line1, landmark, city, state, pincode, country].where((e) => e.trim().isNotEmpty).join(', ');
}

class Region {
  final String id;
  final String name;
  Region.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name']);
}

class PaymentMethod {
  final String id;
  final String name;
  final bool enough;
  PaymentMethod.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name'], asStr(j['id'])),
        enough = asBool(j['enough'], true);
}

class Category {
  final String id;
  final String name;
  final String slug;
  final String? image;
  final List<Category> children;
  Category.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        name = asStr(j['name']),
        slug = asStr(j['slug']),
        image = asStrOrNull(j['image']),
        children = asMapList(j['children']).map(Category.fromJson).toList();
}

class BlogCard {
  final String id;
  final String title;
  final String slug;
  final String excerpt;
  final String? image;
  final String date;
  final String url;
  BlogCard.fromJson(Map<String, dynamic> j)
      : id = asStr(j['id']),
        title = asStr(j['title'], asStr(j['name'])),
        slug = asStr(j['slug']),
        excerpt = asStr(j['excerpt']),
        image = asStrOrNull(j['image']),
        date = asStr(j['date'], asStr(j['published_at'])),
        url = asStr(j['url']);
}

/// A page of results: {items, page, pages, total}.
class Paged<T> {
  final List<T> items;
  final int page;
  final int pages;
  final int total;
  Paged(this.items, this.page, this.pages, this.total);

  factory Paged.fromJson(Object? raw, T Function(Map<String, dynamic>) parse) {
    final j = asMap(raw);
    return Paged(asMapList(j['items']).map(parse).toList(), asInt(j['page'], 1), asInt(j['pages'], 1), asInt(j['total']));
  }
}
