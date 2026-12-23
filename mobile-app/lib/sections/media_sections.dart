import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../api/json.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';

/// An image value: a full address string, or {url} before the server filled it in.
String? imageOf(Object? value, [BuildContext? context]) {
  String? url;
  if (value is String) {
    url = value;
  } else if (value is Map) {
    url = asStrOrNull(value['url']);
  }
  if (url == null || url.isEmpty) return null;
  if (url.startsWith('/') && context != null) return '${AppScope.read(context).config.apiBase}$url';
  return url;
}

/// A page carousel with optional auto play and dot indicators.
class AutoCarousel extends StatefulWidget {
  final int itemCount;
  final IndexedWidgetBuilder itemBuilder;
  final double height;
  final bool autoPlay;
  final int intervalMs;
  final bool showIndicators;
  final double viewportFraction;

  const AutoCarousel({
    super.key,
    required this.itemCount,
    required this.itemBuilder,
    required this.height,
    this.autoPlay = true,
    this.intervalMs = 3000,
    this.showIndicators = true,
    this.viewportFraction = 1,
  });

  @override
  State<AutoCarousel> createState() => _AutoCarouselState();
}

class _AutoCarouselState extends State<AutoCarousel> {
  late final PageController _controller = PageController(viewportFraction: widget.viewportFraction);
  Timer? _timer;
  int _index = 0;

  @override
  void initState() {
    super.initState();
    _schedule();
  }

  @override
  void didUpdateWidget(covariant AutoCarousel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.autoPlay != widget.autoPlay || oldWidget.intervalMs != widget.intervalMs || oldWidget.itemCount != widget.itemCount) _schedule();
  }

  void _schedule() {
    _timer?.cancel();
    if (!widget.autoPlay || widget.itemCount < 2) return;
    _timer = Timer.periodic(Duration(milliseconds: math.max(1000, widget.intervalMs)), (_) {
      if (!mounted || !_controller.hasClients) return;
      final next = (_index + 1) % widget.itemCount;
      _controller.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          height: widget.height,
          child: PageView.builder(
            controller: _controller,
            itemCount: widget.itemCount,
            onPageChanged: (index) => setState(() => _index = index),
            itemBuilder: widget.itemBuilder,
          ),
        ),
        if (widget.showIndicators && widget.itemCount > 1)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < widget.itemCount; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    width: i == _index ? 18 : 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: i == _index ? scheme.primary : scheme.onSurface.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

/// A tappable picture that follows a widget link.
class LinkedImage extends StatelessWidget {
  final Map<String, dynamic> item;
  final double radius;
  final double? height;
  final double? width;

  const LinkedImage({super.key, required this.item, required this.radius, this.height, this.width});

  @override
  Widget build(BuildContext context) {
    final image = NetImage(imageOf(item['image'], context), height: height, width: width, radius: BorderRadius.circular(radius));
    if (!hasLink(item)) return image;
    return GestureDetector(onTap: () => openLink(item), child: image);
  }
}

class SliderSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const SliderSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final slides = asMapList(asMap(c['slider'])['slides']);
    if (slides.isEmpty) return const SizedBox.shrink();
    final full = asBool(c['full_screen']);
    final size = MediaQuery.sizeOf(context);
    final height = full ? math.min(size.width * 1.1, size.height * 0.62) : asDouble(c['height'], 200).clamp(80, 600).toDouble();
    final radius = full ? 0.0 : 14.0;
    return Padding(
      padding: EdgeInsets.symmetric(vertical: full ? 0 : 8),
      child: AutoCarousel(
        itemCount: slides.length,
        height: height,
        intervalMs: 4000,
        itemBuilder: (context, index) {
          final slide = slides[index];
          final heading = asStr(slide['heading']);
          final description = asStr(slide['description']);
          final link = asStr(slide['link']);
          return Padding(
            padding: EdgeInsets.symmetric(horizontal: full ? 0 : 16),
            child: GestureDetector(
              onTap: link.isEmpty ? null : () => openUrl(link),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(radius),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    NetImage(imageOf(slide['image'], context)),
                    if (heading.isNotEmpty || description.isNotEmpty)
                      DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Colors.transparent, Colors.black.withValues(alpha: 0.6)],
                            stops: const [0.45, 1],
                          ),
                        ),
                      ),
                    if (heading.isNotEmpty || description.isNotEmpty)
                      Positioned(
                        left: 16,
                        right: 16,
                        bottom: 16,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (heading.isNotEmpty)
                              Text(heading, maxLines: 2, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w700)),
                            if (description.isNotEmpty)
                              Text(description, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white70, fontSize: 13)),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class BannerSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const BannerSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final banners = asMapList(c['banners']);
    if (banners.isEmpty) return const SizedBox.shrink();
    final banner = banners.first;
    final config = asMap(banner['config']);
    final items = asMapList(banner['items']);
    if (items.isEmpty) return const SizedBox.shrink();
    final radius = asDouble(config['border_radius'], 12);
    final width = MediaQuery.sizeOf(context).width;
    Widget child;
    switch (asStr(banner['type'])) {
      case 'carousel':
        child = AutoCarousel(
          itemCount: items.length,
          height: asDouble(config['height'], 200),
          autoPlay: asBool(config['auto_play'], true),
          intervalMs: asInt(config['auto_play_interval'], 3000),
          showIndicators: asBool(config['show_indicators'], true),
          itemBuilder: (context, index) => Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: LinkedImage(item: items[index], radius: radius),
          ),
        );
      case 'horizontal_scroll':
        final spacing = asDouble(config['spacing'], 12);
        final peek = asDouble(config['peek_amount'], 20);
        final available = width - 16;
        final cardWidth = math.min(available * asDouble(config['card_width'], 0.85), available - peek - spacing).clamp(60, 2000).toDouble();
        final height = asDouble(config['card_height'], 180);
        child = SizedBox(
          height: height,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: items.length,
            separatorBuilder: (_, _) => SizedBox(width: spacing),
            itemBuilder: (context, index) => LinkedImage(item: items[index], radius: radius, width: cardWidth, height: height),
          ),
        );
      case 'grid':
        final spacing = asDouble(config['spacing'], 10);
        child = GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: asInt(config['columns'], 2).clamp(1, 4),
            childAspectRatio: asDouble(config['aspect_ratio'], 1.3).clamp(0.3, 4).toDouble(),
            crossAxisSpacing: spacing,
            mainAxisSpacing: spacing,
          ),
          itemCount: items.length,
          itemBuilder: (context, index) => LinkedImage(item: items[index], radius: radius),
        );
      case 'stacked_cards':
        child = _StackedCards(
          items: items,
          radius: radius,
          visible: asInt(config['visible_cards'], 2).clamp(1, 4),
          offset: asDouble(config['overlap_offset'], 24),
          height: asDouble(config['card_height'], 200),
        );
      default:
        child = Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: LinkedImage(item: items.first, radius: radius, height: asDouble(config['height'], 200), width: double.infinity),
        );
    }
    return Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: child);
  }
}

/// Overlapping cards; swipe the front card to send it to the back.
class _StackedCards extends StatefulWidget {
  final List<Map<String, dynamic>> items;
  final double radius;
  final int visible;
  final double offset;
  final double height;

  const _StackedCards({required this.items, required this.radius, required this.visible, required this.offset, required this.height});

  @override
  State<_StackedCards> createState() => _StackedCardsState();
}

class _StackedCardsState extends State<_StackedCards> {
  int _front = 0;
  double _drag = 0;

  @override
  Widget build(BuildContext context) {
    final count = widget.items.length;
    final shown = math.min(widget.visible, count);
    return SizedBox(
      height: widget.height + (shown - 1) * widget.offset,
      child: Stack(
        children: [
          for (var depth = shown - 1; depth >= 0; depth--)
            Positioned(
              left: 16 + depth * 12.0,
              right: 16 + depth * 12.0,
              top: depth * widget.offset,
              height: widget.height,
              child: _card(context, (_front + depth) % count, depth),
            ),
        ],
      ),
    );
  }

  Widget _card(BuildContext context, int index, int depth) {
    final card = DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.radius),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.12), blurRadius: 10, offset: const Offset(0, 4))],
      ),
      child: Opacity(opacity: depth == 0 ? 1 : (1 - depth * 0.15).clamp(0.4, 1).toDouble(), child: LinkedImage(item: widget.items[index], radius: widget.radius)),
    );
    if (depth != 0) return card;
    return GestureDetector(
      onHorizontalDragUpdate: (details) => setState(() => _drag += details.delta.dx),
      onHorizontalDragEnd: (_) => setState(() {
        if (_drag.abs() > 60) _front = (_front + 1) % widget.items.length;
        _drag = 0;
      }),
      child: Transform.translate(offset: Offset(_drag, 0), child: Transform.rotate(angle: _drag / 1200, child: card)),
    );
  }
}
