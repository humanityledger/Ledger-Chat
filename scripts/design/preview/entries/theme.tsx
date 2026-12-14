import { ThemePickerSheet } from '@/components/chat/ThemePickerSheet';
export default function Preview() {
  return <div className="h-full bg-white"><ThemePickerSheet {...({ open: true, currentThemeId: 'classic', currentBubbleStyle: 'default', currentWallpaper: null, onSelectTheme() {}, onSelectBubbleStyle() {}, onSelectWallpaper() {}, onClose() {} } as any)} /></div>;
}
