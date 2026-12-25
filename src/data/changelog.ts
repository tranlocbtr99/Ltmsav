export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.0.0.5',
    date: '2026-12-25',
    title: 'Linh Thú Tranh Vẽ Thủy Mặc Thật · Cửu Vĩ & Bạch Long 8 Cấp Tiến Hóa',
    highlights: [
      'Thay thế hoàn toàn hình vector bằng 18 bức tranh vẽ Thủy Mặc Trung Hoa sắc nét: Cửu Vĩ (hồng anh đào) và Bạch Long (rồng trắng lam ngọc) hoàn toàn khác biệt.',
      'Mở rộng hệ thống lên 8 giai đoạn tiến hóa riêng biệt (Lv.1 → Lv.8), mỗi cấp một hình dáng thực thụ từ Ấu Thú đến Cửu Vĩ Thần / Thái Hư Long.',
      'Thanh tiến hóa 8 cấp tương tác cho phép chạm xem trước từng hình dáng Lv.1 → Lv.8 ngay trên sảnh nuôi.',
      'Sảnh nền toàn cảnh trăng tròn, thác nước, lầu các & hoa anh đào riêng cho từng loài kèm biểu cảm động khi đói, no, ngủ, vui.',
    ],
  },
  {
    version: '1.0.0.4',
    date: '2026-12-25',
    title: 'Linh Thú Thủy Mặc 3D Trung Hoa (Guofeng Edition)',
    highlights: [
      'Thiết kế lại toàn bộ Linh thú theo phong cách Thủy Mặc 3D Trung Hoa tinh xảo với hiệu ứng gốm ngọc 3D, vòng mực loang, đài sen vân khí và dải lụa tiên.',
      'Bạch Hồ Thủy Mặc tiến hóa từ 1 đuôi lên Cửu Vĩ (9 đuôi) kèm dấu hoa điền chu sa, ngọc bội tua vàng và phượng quan hoàng kim.',
      'Thanh Long Vân Ngọc với sừng ngọc bích, bờm mây thủy mặc, râu rồng uốn lượn, Long Châu phát sáng và đôi cánh tiên ở cấp tối đa.',
      'Sảnh nuôi Sơn Thủy có núi mây 3 lớp, cành mai đỏ, trăng vàng và ấn triện chu sa tương thích cả nền sáng giấy Tuyên lẫn nền tối ngọc mực.',
    ],
  },
  {
    version: '1.0.0.3',
    date: '2026-12-25',
    title: 'OTA Tải & Cài đặt trong app · Sửa nháp AI · Linh thú Tiết kiệm',
    highlights: [
      'Tải cập nhật APK ngay trong app với thanh tiến trình thực, xem "Có gì mới" bất cứ lúc nào, chọn "Cài đặt ngay" hoặc "Để cài đặt sau".',
      'Thẻ nháp giao dịch thông minh của AI hỗ trợ nút "Sửa" trực tiếp (loại Thu/Chi/Chuyển, số tiền, mô tả, ví, danh mục, ngày) trước khi ghi sổ.',
      'Ra mắt tính năng Nuôi Linh Thú Tiết Kiệm (Mochi Hồ Ly & Rồng Mây) với 5 cấp tiến hóa theo tổng tiền tiết kiệm, biểu cảm sống động, chạm để vuốt ve.',
      'Tùy chỉnh mức cho ăn tối thiểu mỗi ngày & giờ nhắc cho ăn hàng ngày để linh thú không bị đói.',
      'Tinh chỉnh thanh tiêu đề tab Chờ duyệt gọn gàng trên màn hình nhỏ 390px.',
    ],
  },
  {
    version: '1.0.0.2',
    date: '2026-12-25',
    title: 'Flagship Grand UI Overhaul & Theme Studio 4 phong cách',
    highlights: [
      'Bộ 9 artwork 3D độ phân giải cao (chỉ 249 KB) cho Hero, thẻ ngân hàng kim loại, quả cầu AI 3D và hũ tiết kiệm.',
      'Theme Studio 4 phong cách cao cấp: Glacier Crystal, Obsidian Gold, Emerald Prestige, Aurora Violet.',
      'Biểu đồ vòng tròn phát sáng BloomStats, đường cong dự báo 30 ngày vẽ từ dữ liệu thật, Member Passport.',
      'Sửa lỗi cắt chữ 4 tab Kế hoạch và lỗi xếp lớp mặt sau thẻ lật 3D.',
    ],
  },
  {
    version: '1.0.0.1',
    date: '2026-12-25',
    title: 'Khóa ký cố định OTA vĩnh viễn & AI Stress Test 10.000 câu',
    highlights: [
      'Ghim cứng chữ ký phát hành cố định trong CI để mọi bản sau cập nhật đè/OTA liền mạch không cần gỡ app.',
      'Vượt qua 134 unit tests và stress test 10.000 câu thoại tiếng Việt (0 lỗi).',
      'Sửa lỗi phân loại hướng Thu/Chi từ thông báo ngân hàng và thêm nút đảo nhanh 1 chạm.',
    ],
  },
];
