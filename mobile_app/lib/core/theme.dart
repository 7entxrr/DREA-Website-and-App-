import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

/// Same palette as the website: neutral dark, lime + violet accents.
class C {
  static const bg = Color(0xFF0A0A0B);
  static const sidebar = Color(0xFF0F0F10);
  static const panel = Color(0xFF151517);
  static const panel2 = Color(0xFF1C1C1F);
  static const panel3 = Color(0xFF242428);
  static const line = Color(0xFF26262A);
  static const muted = Color(0xFF8B8B92);
  static const dim = Color(0xFF5C5C63);
  static const ink = Color(0xFFF2F2F3);
  static const accent = Color(0xFFC8F031);
  static const accentInk = Color(0xFF0A0A0B);
  static const violet = Color(0xFF8B5CF6);
  static const lavender = Color(0xFFB9B2FA);
  static const up = Color(0xFF4ADE80);
  static const down = Color(0xFFF43F5E);
  static const warn = Color(0xFFF59E0B);

  // pair identity (validated palette, dark)
  static const pair1 = Color(0xFFC47F12);
  static const pair2 = Color(0xFF8A68E8);
  static const pair3 = Color(0xFF2A91B8);
  static const pair4 = Color(0xFF6F9A1A);
}

ThemeData buildTheme() {
  final base = ThemeData(brightness: Brightness.dark, useMaterial3: true);
  final text = GoogleFonts.manropeTextTheme(base.textTheme).apply(bodyColor: C.ink, displayColor: C.ink);
  return base.copyWith(
    scaffoldBackgroundColor: C.bg,
    colorScheme: base.colorScheme.copyWith(
      primary: C.accent,
      onPrimary: C.accentInk,
      secondary: C.violet,
      surface: C.panel,
      error: C.down,
    ),
    textTheme: text,
    dividerColor: C.line,
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}

const tabular = [FontFeature.tabularFigures()];
