import 'package:flutter/material.dart';
import 'package:delivery_dash/theme/app_theme.dart';
import 'package:delivery_dash/widgets/wheel_scrollbar.dart';

class WheelNavItem {
  const WheelNavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
}

/// Bottom navigation dengan roda sepeda: saat tab berpindah, roda
/// menggelinding di "jalan" menuju tab tujuan sambil berputar.
class WheelNavBar extends StatelessWidget {
  const WheelNavBar({
    super.key,
    required this.items,
    required this.selectedIndex,
    required this.onSelected,
  });

  final List<WheelNavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onSelected;

  static const double _wheel = 26;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);

    return Material(
      color: palette.surface,
      elevation: 3,
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 72,
          child: LayoutBuilder(
            builder: (context, box) {
              final w = box.maxWidth / items.length;
              return TweenAnimationBuilder<double>(
                tween: Tween<double>(end: selectedIndex.toDouble()),
                duration: const Duration(milliseconds: 600),
                curve: Curves.easeInOutCubic,
                builder: (context, pos, _) {
                  return Stack(
                    children: [
                      // Jalan
                      Positioned(
                        left: 0,
                        right: 0,
                        top: _wheel + 3,
                        height: 2,
                        child: ColoredBox(color: palette.line),
                      ),
                      // Roda: putaran = jarak tempuh / jari-jari
                      Positioned(
                        left: (pos + 0.5) * w - _wheel / 2,
                        top: 3,
                        child: BikeWheel(
                          size: _wheel,
                          angle: pos * w / (_wheel / 2),
                          tire: palette.accent,
                          fill: palette.surface,
                          reflector: amber,
                        ),
                      ),
                      Row(
                        children: [
                          for (var i = 0; i < items.length; i++)
                            Expanded(
                              child: _NavTile(
                                item: items[i],
                                selected: i == selectedIndex,
                                onTap: () => onSelected(i),
                              ),
                            ),
                        ],
                      ),
                    ],
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }
}

class _NavTile extends StatelessWidget {
  const _NavTile({
    required this.item,
    required this.selected,
    required this.onTap,
  });

  final WheelNavItem item;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final color = selected ? palette.accent : palette.muted;
    return Semantics(
      button: true,
      selected: selected,
      label: item.label,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.only(top: 34),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.start,
            children: [
              AnimatedScale(
                scale: selected ? 1.12 : 1.0,
                duration: const Duration(milliseconds: 300),
                curve: Curves.easeOutBack,
                child: Icon(
                  selected ? item.selectedIcon : item.icon,
                  size: 22,
                  color: color,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: selected ? FontWeight.w800 : FontWeight.w500,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
