export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.0.0.9',
    date: '2026-12-26',
    title: 'Linh Thú Thủy Mặc Ultra-HD 1024px · Chuyển Động 3D Sống Động (Depth-Anything-V2 & GLSL)',
    highlights: [
      'Thay thế toàn bộ 16 linh thú bằng bộ tranh 3D Thủy Mặc Ultra-HD 1024×1024 sắc nét đến từng sợi lông, mắt long lanh, mũi/miệng/ria mép, vảy rồng, móng vuốt và đuôi hoa anh đào (Cửu Vĩ Lv.1→Lv.8 & Bạch Long Lv.1→Lv.8).',
      'Nâng cấp sân khấu WebGL lên lưới 160×160 (51.200 tam giác) tích hợp bản đồ chiều sâu AI Depth-Anything-V2 & shader GLSL: thở theo nhịp ngực, vẫy đuôi/uốn mình mềm mại, gật đầu tự nhiên, ánh sáng viền ngọc/anh đào, phản xạ lấp lánh từng sợi lông & vảy rồng ở 60fps.',
      'Thêm hiệu ứng tương tác chạm nhảy/sóng xung kích, cho ăn hút linh khí và lớp hạt linh khí trước/sau tạo chiều sâu không gian.',
      'Gỡ bỏ hoàn toàn chế độ 360°/.glb độ phân giải thấp và trình nhập .glb để APK nhẹ hơn, tải tức thì và đồng nhất chất lượng hình ảnh.',
    ],
  },
  {
    version: '1.0.0.8',
    date: '2026-12-26',
    title: 'Đầy Đủ 16/16 Linh Thú 3D Khối Kín Xoay 360° (TripoSR AI + InstantMesh)',
    highlights: [
      'Nâng cấp trọn bộ cả 16 cấp tiến hóa (Cửu Vĩ Lv.1→Lv.8 và Bạch Long Lv.1→Lv.8) lên mô hình 3D (.glb) khối kín watertight dựng bằng AI 3D, xoay tự do 360° mặc định.',
      'Chuyển đổi mượt mà giữa 3 chế độ xem: 360° (.glb AI), 3D (Relief sắc nét), và 2D (Tranh Thủy Mặc gốc).',
      'Giữ trọn hỗ trợ nhập mô hình .glb tùy chỉnh ngoại tuyến theo từng cấp và ánh sáng PBR IBL dịu mắt.',
    ],
  },
  {
    version: '1.0.0.7',
    date: '2026-12-25',
    title: 'Linh Thú 3D Thủy Mặc Trung Thực · Nghiêng 3D Relief & Xoay 360° (.glb)',
    highlights: [
      'Nâng cấp sảnh Linh thú lên công nghệ 3D Relief WebGL trung thực 100% với tranh Thủy Mặc Cửu Vĩ & Bạch Long (16 cấp sắc nét, nghiêng tương tác ±26°, hạt linh khí 3D, đài sen ngọc phát sáng và ánh lụa chuyển động).',
      'Giữ trọn chế độ xoay 360° (.glb) cho 3 mô hình AI 3D rắn chắc đẹp nhất (Cửu Vĩ Lv.3, Lv.4, Lv.8) với ánh sáng PBR IBL dịu mắt cùng bộ nhập mô hình .glb tùy chỉnh (Meshy/Tripo3D/Blender) cho bất kỳ cấp nào.',
      'Tối ưu dung lượng APK gọn nhẹ hơn bằng cách loại bỏ hoàn toàn các mô hình 3D bị rỗng/lỗi.',
      'Sửa triệt để lỗi cắt chữ tab "Chuyển" trên hộp thoại Thêm/Sửa giao dịch ở màn hình 390px.',
    ],
  },
  {
    version: '1.0.0.6',
    date: '2026-12-25',
    title: 'Thủy Mặc Hiện Đại (Modern Shuimo) & Linh Thú 3D (.glb) 16 Cấp',
    highlights: [
      'Thiết kế lại toàn bộ giao diện theo phong cách Thủy Mặc Hiện Đại (Modern Shuimo): giấy Tuyên ngà ấm, mực đêm huyền bí, ấn triện chu sa và nền núi mây đồng bộ cả màn hình chính, hộp thoại, xác nhận và cài đặt.',
      'Cập nhật 4 giao diện Theme Studio: Thủy Mặc Bạch Vân, Huyền Mặc Hoàng Kim, Thanh Ngọc Sơn Thủy và Yên Hà Mặc Vận với độ tương phản rõ nét trên cả Light & Dark.',
      'Nâng cấp Linh Thú Tiết Kiệm sang mô hình 3D (.glb) thật xoay 360° với 16 giai đoạn riêng biệt (Cửu Vĩ Lv.1→Lv.8 và Bạch Long Lv.1→Lv.8) kèm chuyển đổi nhanh 3D / 2D.',
      'Hỗ trợ nhập mô hình 3D (.glb) tùy chỉnh ngoại tuyến theo từng loài và cấp tiến hóa ngay trong cài đặt linh thú.',
    ],
  },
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
