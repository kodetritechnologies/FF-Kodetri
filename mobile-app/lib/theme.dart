import 'package:flutter/material.dart';

import 'config.dart';

/// A Material 3 theme from the admin's eight colours for one brightness.
ThemeData buildTheme(AppColors colors, Brightness brightness) {
  final set = brightness == Brightness.dark ? colors.dark : colors.light;
  final primary = set['primary']!;
  final background = set['background']!;
  final onBackground = set['onBackground']!;
  final surface = set['surface']!;
  final onSurface = set['onSurface']!;
  final seeded = ColorScheme.fromSeed(seedColor: primary, brightness: brightness);
  final scheme = seeded.copyWith(
    primary: primary,
    onPrimary: set['onPrimary'],
    secondary: set['secondary'],
    onSecondary: set['onSecondary'],
    surface: background,
    onSurface: onBackground,
    surfaceContainerLowest: background,
    surfaceContainerLow: Color.lerp(background, surface, 0.5),
    surfaceContainer: surface,
    surfaceContainerHigh: Color.lerp(surface, onSurface, 0.04),
    surfaceContainerHighest: Color.lerp(surface, onSurface, 0.08),
    onSurfaceVariant: Color.lerp(onSurface, background, 0.3),
    primaryContainer: Color.lerp(background, primary, 0.16),
    onPrimaryContainer: Color.lerp(primary, onBackground, 0.55),
    outlineVariant: Color.lerp(background, onBackground, 0.14),
  );
  final radius = BorderRadius.circular(12);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    brightness: brightness,
    scaffoldBackgroundColor: background,
    appBarTheme: AppBarTheme(
      backgroundColor: background,
      foregroundColor: onBackground,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 1,
      centerTitle: false,
      titleTextStyle: TextStyle(color: onBackground, fontSize: 20, fontWeight: FontWeight.w600),
    ),
    cardTheme: CardThemeData(
      color: surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius),
      clipBehavior: Clip.antiAlias,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: surface,
      indicatorColor: primary.withValues(alpha: 0.18),
      surfaceTintColor: Colors.transparent,
      labelTextStyle: WidgetStatePropertyAll(TextStyle(fontSize: 12, color: onSurface, fontWeight: FontWeight.w500)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surface,
      border: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: onSurface.withValues(alpha: 0.08))),
      focusedBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: primary, width: 1.5)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(64, 48), shape: RoundedRectangleBorder(borderRadius: radius)),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(minimumSize: const Size(64, 48), shape: RoundedRectangleBorder(borderRadius: radius)),
    ),
    chipTheme: ChipThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: background, surfaceTintColor: Colors.transparent, showDragHandle: true),
    dialogTheme: DialogThemeData(backgroundColor: background, surfaceTintColor: Colors.transparent),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
    dividerTheme: DividerThemeData(color: onBackground.withValues(alpha: 0.1), space: 1),
  );
}
