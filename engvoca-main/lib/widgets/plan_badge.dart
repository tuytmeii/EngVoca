import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

class PlanBadge extends StatelessWidget {
  final String plan;
  const PlanBadge({super.key, required this.plan});

  @override
  Widget build(BuildContext context) {
    final premium = plan == 'premium';
    final color = premium ? const Color(0xFFD97706) : AppTheme.primary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(color: color.withOpacity(0.12), borderRadius: BorderRadius.circular(10)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(premium ? Icons.diamond_rounded : Icons.star_rounded, size: 11, color: color),
          const SizedBox(width: 3),
          Text(premium ? 'Premium' : 'Plus', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: color)),
        ],
      ),
    );
  }
}
