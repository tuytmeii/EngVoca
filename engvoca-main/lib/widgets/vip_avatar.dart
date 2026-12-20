import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

class VipAvatar extends StatelessWidget {
  final String? avatar;
  final String displayName;
  final String plan;
  final double radius;
  final bool showBadge;

  const VipAvatar({
    super.key,
    this.avatar,
    required this.displayName,
    required this.plan,
    this.radius = 28,
    this.showBadge = true,
  });

  bool get _isVip => plan == 'plus' || plan == 'premium';
  Color get _accent =>
      plan == 'premium' ? const Color(0xFFF59E0B) : AppTheme.primary;

  @override
  Widget build(BuildContext context) {
    final child = Container(
      padding: EdgeInsets.all(_isVip ? 3 : 0),
      decoration: BoxDecoration(
        color: _isVip ? _accent : Colors.transparent,
        shape: BoxShape.circle,
        boxShadow: _isVip
            ? [BoxShadow(color: _accent.withOpacity(0.28), blurRadius: 10)]
            : null,
      ),
      child: CircleAvatar(
        radius: radius,
        backgroundColor: _accent.withOpacity(0.12),
        backgroundImage: _imageProvider(),
        child: _imageProvider() == null
            ? Text(
                displayName.isEmpty
                    ? 'U'
                    : displayName.characters.first.toUpperCase(),
                style: TextStyle(
                    color: _accent,
                    fontSize: radius * 0.65,
                    fontWeight: FontWeight.w800),
              )
            : null,
      ),
    );
    if (!showBadge || !_isVip) return child;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        child,
        Positioned(
          right: -2,
          bottom: -2,
          child: Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
                color: _accent,
                shape: BoxShape.circle,
                border: Border.all(color: Colors.white, width: 2)),
            child: Icon(
                plan == 'premium' ? Icons.diamond_rounded : Icons.star_rounded,
                size: radius * 0.38,
                color: Colors.white),
          ),
        ),
      ],
    );
  }

  ImageProvider? _imageProvider() {
    final value = avatar?.trim();
    if (value == null || value.isEmpty || value.contains('default_avatar'))
      return null;
    if (value.startsWith('http://') || value.startsWith('https://'))
      return NetworkImage(value);
    if (value.startsWith('/')) return FileImage(File(value));
    if (value.startsWith('assets/')) return AssetImage(value);
    if (value.startsWith('data:image')) {
      final encoded = value.split(',').last;
      try {
        return MemoryImage(const Base64Decoder().convert(encoded));
      } catch (_) {
        return null;
      }
    }
    return null;
  }
}
