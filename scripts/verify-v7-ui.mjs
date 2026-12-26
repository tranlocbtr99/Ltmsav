import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

await mkdir('ui-proof/v7', { recursive: true });
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4174'], {
  stdio: 'inherit',
});

let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:4174');
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  assert.ok(ready, 'Vite preview server did not start in time');

  browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: 'Asia/Ho_Chi_Minh',
    serviceWorkers: 'block',
    hasTouch: true,
  });

  await context.addInitScript(() => {
    if (localStorage.getItem('ltmsav-v7-proof')) return;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const iso = now.toISOString();

    localStorage.setItem('ltmsav_schema_version', '9');
    localStorage.setItem('ltmsav_language', 'vi');
    localStorage.setItem('ltmsav_accounts_v1', JSON.stringify([
      {
        id: 'acc_vcb',
        name: 'Vietcombank',
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        type: 'bank',
        balance: 4945000,
        currency: 'VND',
        iconName: 'Landmark',
        color: '#0ea5e9',
      },
      {
        id: 'acc_cash',
        name: 'Tiền mặt',
        type: 'cash',
        balance: 1200000,
        currency: 'VND',
        iconName: 'Banknote',
        color: '#059669',
      },
      {
        id: 'acc_credit',
        name: 'Thẻ TCB Visa',
        bankName: 'Techcombank',
        accountNumber: '4455',
        type: 'credit',
        balance: -1500000,
        creditLimit: 20000000,
        statementDay: 20,
        paymentDueDay: 5,
        currency: 'VND',
        iconName: 'CreditCard',
        color: '#1e293b',
      },
    ]));
    localStorage.setItem('ltmsav_categories_v1', JSON.stringify([
      { id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#f59e0b', isDefault: true },
      { id: 'cat_shopping', name: 'Mua sắm', type: 'expense', iconName: 'ShoppingBag', color: '#ec4899', isDefault: true },
      { id: 'cat_salary', name: 'Lương', type: 'income', iconName: 'Briefcase', color: '#10b981', isDefault: true },
    ]));
    localStorage.setItem('ltmsav_transactions_v1', JSON.stringify([
      { id: 'tx_1', type: 'expense', amount: 55000, accountId: 'acc_vcb', categoryId: 'cat_food', date: today, description: 'Cà phê sáng', createdAt: iso },
      { id: 'tx_2', type: 'income', amount: 15000000, accountId: 'acc_vcb', categoryId: 'cat_salary', date: today, description: 'Lương tháng 12', createdAt: iso },
      { id: 'tx_del', type: 'expense', amount: 30000, accountId: 'acc_cash', categoryId: 'cat_food', date: today, description: 'Khoản đã xóa nhầm', createdAt: iso, deletedAt: iso },
    ]));
    localStorage.setItem('ltmsav_pending_bank_tx_v1', JSON.stringify([
      {
        id: 'pbt_demo1',
        dedupHash: 'demo0001',
        packageName: 'com.VCB',
        bankLabel: 'Vietcombank',
        type: 'expense',
        amount: 45000,
        balanceAfter: 4900000,
        description: 'Highlands Coffee',
        rawTitle: 'Vietcombank',
        rawText: 'SD TK 6789 -45,000 VND. SD: 4,900,000 VND. ND: Highlands Coffee',
        receivedAt: iso,
        status: 'pending',
        matchedAccountId: 'acc_vcb',
        suggestedCategoryId: 'cat_food',
      },
    ]));
    localStorage.setItem('ltmsav_savings_goals_v1', JSON.stringify([
      {
        id: 'goal_1',
        name: 'Quỹ dự phòng',
        targetAmount: 20000000,
        currentAmount: 8500000,
        deadline: '2027-06-30',
        color: '#007aff',
        iconName: 'PiggyBank',
        createdAt: iso,
      },
    ]));
    localStorage.setItem('ltmsav_debts_v1', JSON.stringify([
      {
        id: 'inst_1',
        type: 'debt',
        person: 'iPhone 16',
        itemName: 'iPhone 16',
        amount: 12000000,
        remainingAmount: 6000000,
        accountId: 'acc_vcb',
        status: 'active',
        createdAt: iso,
        debtCategory: 'installment',
        isInstallment: true,
        monthlyInstallmentAmount: 2000000,
        monthlyPaymentDay: Math.min(28, now.getDate()),
        totalInstallments: 6,
        paidInstallments: 3,
      },
    ]));
    localStorage.setItem('ltmsav_settings_v1', JSON.stringify({
      theme: 'light',
      securityEnabled: false,
      pinCode: '',
      biometricEnabled: false,
      allowNegativeBalance: false,
      currency: 'VND',
      autoConfirmAi: false,
      bankCaptureEnabled: true,
      bankIncludeSms: true,
    }));
    localStorage.setItem('ltmsav-v7-proof', 'yes');
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('http://127.0.0.1:4174');
  const nav = page.locator('nav[aria-label="Điều hướng chính"]');
  await nav.getByRole('button', { name: /Trang chủ/ }).waitFor({ timeout: 15000 });

  // Verify all 6 screens in light & dark mode with zero horizontal overflow
  const screens = [
    { label: 'Trang chủ', isHeader: false, file: 'home' },
    { label: 'Sổ cái', isHeader: false, file: 'ledger' },
    { label: 'AI', isHeader: false, file: 'ai' },
    { label: 'Tài sản', isHeader: false, file: 'assets' },
    { label: 'Kế hoạch', isHeader: false, file: 'plan' },
    { label: 'Hồ sơ và Cài đặt', isHeader: true, file: 'profile' },
  ];

  for (const dark of [false, true]) {
    await page.evaluate(d => document.documentElement.classList.toggle('dark', d), dark);
    for (const s of screens) {
      const scope = s.isHeader ? page.locator('header') : nav;
      await scope.getByRole('button', { name: s.isHeader ? s.label : new RegExp(`^${s.label}`) }).click();
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.ok(!overflow, `Horizontal overflow on ${s.file} (${dark ? 'dark' : 'light'})`);
      await page.screenshot({ animations: 'disabled', path: `ui-proof/v7/${s.file}-${dark ? 'dark' : 'light'}.png` });
      if (s.file === 'home') {
        await page.screenshot({ animations: 'disabled', path: `ui-proof/v1006_home-${dark ? 'dark' : 'light'}.png` });
      }
    }
  }

  // Light mode interactive flow checks
  await page.evaluate(() => document.documentElement.classList.remove('dark'));

  // 0. Capture AddTransactionModal (v1007_modal-add-tx.png)
  await nav.getByRole('button', { name: /Trang chủ/ }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: 'Ghi nhanh' }).first().click();
  await page.waitForTimeout(350);
  const addTxOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert.ok(!addTxOverflow, 'Horizontal overflow on AddTransactionModal');
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1006_modal-add-tx.png' });
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1007_modal-add-tx.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  // Fallback close button if Escape didn't close the sheet
  const closeAddBtn = page.getByRole('button', { name: 'Đóng' }).first();
  if (await closeAddBtn.isVisible().catch(() => false)) {
    await closeAddBtn.click();
    await page.waitForTimeout(250);
  }

  // 1. Grand Wealth Hero Artwork check -> AeroIsland -> ExpenseInbox -> Chi/Thu toggle -> Balance sync approve
  await nav.getByRole('button', { name: /Trang chủ/ }).click();
  const artStats = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img[src^="/art/"]')];
    return { total: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length };
  });
  assert.ok(artStats.total >= 3 && artStats.loaded >= 3, `Expected loaded /art/ images on Home, got ${JSON.stringify(artStats)}`);
  await page.getByText(/1 biến động ngân hàng chờ duyệt/).waitFor();
  await page.getByText(/Dự báo dòng tiền 30 ngày/).waitFor();
  await page.getByText(/1 biến động ngân hàng chờ duyệt/).click();
  await page.getByText(/Số dư sau GD:/).waitFor();
  const dirToggle = page.getByRole('button', { name: /Đổi loại Thu hoặc Chi cho Vietcombank/ });
  await dirToggle.waitFor();
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pending-inbox.png' });
  await dirToggle.click();
  assert.match(await dirToggle.innerText(), /Thu vào/);
  await dirToggle.click();
  assert.match(await dirToggle.innerText(), /Chi ra/);
  await page.getByRole('button', { name: /Duyệt & Khớp số dư/ }).click();
  await page.waitForTimeout(450);

  // 2. LustreWallet card flip on Assets screen
  await nav.getByRole('button', { name: /Tài sản/ }).click();
  const flipBtn = page.getByRole('button', { name: 'Lật thẻ Vietcombank' });
  await flipBtn.waitFor();
  await flipBtn.click();
  await page.waitForTimeout(300);
  assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true');
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/lustre-wallet-flipped.png' });

  // 2b. Capture Confirmation dialog (v1006_modal-confirm.png) on Assets
  await page.getByRole('button', { name: 'Xóa Tiền mặt' }).click();
  await page.getByRole('alertdialog').waitFor({ timeout: 5000 });
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1006_modal-confirm.png' });
  await page.getByRole('alertdialog').getByRole('button', { name: /Hủy/ }).click();
  await page.waitForTimeout(200);

  // 3. SavingsPots & Plan tab non-truncation check
  await nav.getByRole('button', { name: /Kế hoạch/ }).click();
  const planTabs = page.getByRole('group', { name: 'Phân mục kế hoạch' });
  const truncatedTab = await planTabs.locator('button').evaluateAll(btns =>
    btns.filter(b => b.scrollWidth > b.clientWidth + 2).map(b => b.textContent)
  );
  assert.equal(truncatedTab.length, 0, `Truncated Plan tabs: ${truncatedTab.join(', ')}`);
  await planTabs.getByRole('button', { name: /Hũ \(1\)/ }).click();
  await page.getByText('Quỹ dự phòng').waitFor();
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/savings-pots.png' });
  await planTabs.getByRole('button', { name: 'Định kỳ' }).click();
  await page.getByText(/Nhắc nhở cục bộ/).waitFor();

  // 4. AI Mascot, Voice & Receipt scan buttons
  await nav.getByRole('button', { name: /^AI/ }).click();
  await page.getByText('LTMsav AI Studio').waitFor();
  await page.getByRole('button', { name: 'Quét hóa đơn hoặc ảnh chuyển khoản' }).waitFor();
  await page.getByRole('button', { name: 'Nhập bằng giọng nói tiếng Việt' }).waitFor();

  // 5. DayStrip, BloomStats Reports & BinUndo restore bar on Ledger screen
  await nav.getByRole('button', { name: /Sổ cái/ }).click();
  await page.getByRole('group', { name: 'Phân mục sổ cái' }).getByRole('button', { name: 'Giao dịch' }).click();
  await page.getByRole('group', { name: 'Chọn nhanh 7 ngày gần nhất' }).waitFor();
  await page.getByText(/Khoản đã xóa nhầm/).waitFor();
  await page.getByRole('group', { name: 'Phân mục sổ cái' }).getByRole('button', { name: 'Báo cáo' }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/reports-bloom.png' });

  // 6. v1.0.0.9 Ultra-HD 160x160 GLSL Articulated 3D Spirit Pets (ZERO 360° / ZERO .glb importer)
  await nav.getByRole('button', { name: /Kế hoạch/ }).click();
  await page.getByRole('group', { name: 'Phân mục kế hoạch' }).getByRole('button', { name: /Hũ \(1\)/ }).click();
  const evoStrip = page.getByRole('group', { name: '8 giai đoạn tiến hóa linh thú' });
  await evoStrip.waitFor();
  assert.equal(await evoStrip.locator('button').count(), 8, 'Expected 8 evolution stage buttons');

  const verify3DCanvas = async (label, settleMs = 1200) => {
    const canvas = page.locator('.sm-pet-3d-wrap canvas, canvas.sm-pet-3d-canvas').first();
    await canvas.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(settleMs);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const box = await canvas.boundingBox();
    assert.ok(box && box.width >= 100 && box.height >= 100, `Expected non-zero 3D WebGL canvas for ${label}, got ${JSON.stringify(box)}`);
    const hasWebGL = await canvas.evaluate(el => {
      try {
        const gl = el.getContext('webgl2') || el.getContext('webgl');
        return Boolean(gl && el.width > 0 && el.height > 0);
      } catch {
        return false;
      }
    });
    assert.ok(hasWebGL, `WebGL context unavailable on canvas for ${label}`);
    console.log(`3D canvas verified for ${label}: ${Math.round(box.width)}x${Math.round(box.height)}`);
  };

  // Assert ZERO "360°" button on mode toggle (only 3D | 2D)
  const modeGroup = page.getByRole('group', { name: 'Chế độ hiển thị linh thú' });
  await modeGroup.getByRole('button', { name: '3D', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await modeGroup.getByRole('button', { name: '360°' }).count(), 0, '360° button must be completely removed in v1.0.0.9');
  assert.equal(await modeGroup.locator('button').count(), 2, 'Expected strictly 2 mode buttons (3D | 2D)');
  await modeGroup.getByRole('button', { name: '3D', exact: true }).click();

  const capturePetCrop = async (levelLabel, settleMs = 1100) => {
    await evoStrip.getByRole('button', { name: new RegExp(`^Lv\\.${levelLabel}\\b|Lv\\.${levelLabel}\\s`) }).first().click();
    await verify3DCanvas(`glsl-lv${levelLabel}`, settleMs);
    const canvasEl = page.locator('.sm-pet-3d-wrap canvas, canvas.sm-pet-3d-canvas').first();
    const buf = await canvasEl.screenshot({ animations: 'allow' });
    return `data:image/png;base64,${buf.toString('base64')}`;
  };

  const sheetItems = [];
  for (let lv = 1; lv <= 8; lv++) {
    const dataUrl = await capturePetCrop(lv, lv === 5 ? 1400 : 950);
    sheetItems.push({ label: `fox-lv${lv}`, dataUrl });
  }
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1009_pet-fox-lv8.png' });
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-evo-preview.png' });

  // Cửu Vĩ Lv.5 closeup + multi-frame real-time motion proof (t=0ms vs t=700ms vs post-tap)
  await evoStrip.getByRole('button', { name: /Lv\.5/ }).first().click();
  await verify3DCanvas('Cửu Vĩ Lv.5 (160x160 GLSL)', 1400);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1009_pet-fox-closeup.png' });
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-cuuvi-light.png' });

  const foxCanvas = page.locator('.sm-pet-3d-wrap canvas, canvas.sm-pet-3d-canvas').first();
  const f0Buf = await foxCanvas.screenshot({ animations: 'allow' });
  await page.waitForTimeout(700);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const f700Buf = await foxCanvas.screenshot({ animations: 'allow' });
  const cBox = await foxCanvas.boundingBox();
  await page.mouse.click(cBox.x + cBox.width / 2, cBox.y + cBox.height / 2);
  await page.waitForTimeout(200);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const fTapBuf = await foxCanvas.screenshot({ animations: 'allow' });

  const motionStats = await page.evaluate(async ([b0, b700, bTap]) => {
    const loadImg = (b64) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = `data:image/png;base64,${b64}`;
    });
    const toData = (img) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    };
    const diffPct = (a, b) => {
      let diff = 0;
      const total = a.length / 4;
      for (let i = 0; i < a.length; i += 4) {
        const dr = Math.abs(a[i] - b[i]);
        const dg = Math.abs(a[i + 1] - b[i + 1]);
        const db = Math.abs(a[i + 2] - b[i + 2]);
        if (dr + dg + db > 12) diff++;
      }
      return Number(((diff / total) * 100).toFixed(2));
    };
    const [d0, d700, dTap] = await Promise.all([loadImg(b0).then(toData), loadImg(b700).then(toData), loadImg(bTap).then(toData)]);
    return {
      t0ToT700Pct: diffPct(d0, d700),
      t0ToPostTapPct: diffPct(d0, dTap),
      t700ToPostTapPct: diffPct(d700, dTap),
    };
  }, [f0Buf.toString('base64'), f700Buf.toString('base64'), fTapBuf.toString('base64')]);
  console.log(`MOTION PROOF (Cửu Vĩ Lv.5): ${JSON.stringify(motionStats)}`);
  assert.ok(motionStats.t0ToT700Pct > 0.5, `Expected >0.5% animated pixels between t=0ms and t=700ms, got ${motionStats.t0ToT700Pct}%`);

  // Open Pet Config Sheet & assert ZERO .glb importer UI
  await page.getByRole('button', { name: 'Cài đặt linh thú' }).click();
  const configDialog = page.getByRole('dialog');
  await configDialog.waitFor({ timeout: 5000 });
  const configText = await configDialog.innerText();
  assert.ok(!/\.glb|mô hình 3d tùy chỉnh|tải lên file/i.test(configText), `Custom .glb importer UI must be removed in v1.0.0.9! Found text: ${configText.slice(0, 300)}`);
  assert.equal(await configDialog.locator('input[type="file"]').count(), 0, 'Expected zero file upload inputs (.glb importer) in Pet Settings');
  console.log('Verified ZERO .glb importer UI inside Pet Settings!');

  // Switch to Bạch Long & capture all 8 dragon GLSL stages (Dark mode)
  await page.getByRole('button', { name: /Bạch Long/ }).click();
  await page.getByRole('button', { name: 'Lưu cài đặt linh thú' }).click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  for (let lv = 1; lv <= 8; lv++) {
    const dataUrl = await capturePetCrop(lv, 950);
    sheetItems.push({ label: `dragon-lv${lv}`, dataUrl });
  }
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1009_pet-dragon-lv8.png' });
  await evoStrip.getByRole('button', { name: /Lv\.5/ }).first().click();
  await verify3DCanvas('Bạch Long Lv.5 (160x160 GLSL Dark)', 1400);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1009_pet-dragon-closeup.png' });
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-bachlong-dark.png' });

  const sheetB64 = await page.evaluate(async (items) => {
    const size = 1024, cell = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < items.length; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      const x = col * cell, y = row * cell;
      ctx.fillStyle = i < 8 ? '#ede8de' : '#12171e';
      ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = items[i].dataUrl; });
      const scale = Math.min((cell - 12) / img.width, (cell - 32) / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, x + (cell - w) / 2, y + 4 + ((cell - 28) - h) / 2, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(x + 6, y + cell - 24, cell - 12, 18);
      ctx.fillStyle = '#f2ede2';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(items[i].label, x + cell / 2, y + cell - 11);
    }
    return c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }, sheetItems);
  const { writeFile } = await import('node:fs/promises');
  await writeFile('ui-proof/v1009_pet-sheet.png', Buffer.from(sheetB64, 'base64'));
  console.log('4x4 v1.0.0.9 ultra-HD GLSL pet sheet written to ui-proof/v1009_pet-sheet.png');
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await page.getByRole('button', { name: /\+20k|\+20\.000/i }).first().click();
  await page.waitForTimeout(300);

  // 7. Editable AI Draft Card: parse -> Sửa -> change amount -> Lưu & Ghi sổ
  await nav.getByRole('button', { name: /^AI/ }).click();
  await page.getByPlaceholder(/Hỏi, nói hoặc quét hóa đơn/).fill('Ăn trưa 45k tiền mặt');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await page.getByRole('button', { name: 'Sửa' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByRole('textbox', { name: 'Số tiền giao dịch' }).fill('55000');
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/ai-edit-draft.png' });
  await page.getByRole('button', { name: /Lưu & Ghi sổ/ }).click();
  await page.waitForTimeout(250);

  // 8. Theme Studio switching + "Có gì mới" Changelog Modal
  await page.locator('header').getByRole('button', { name: 'Hồ sơ và Cài đặt' }).click();
  const themeHeading = page.getByText('Kho giao diện (Theme Studio)');
  await themeHeading.waitFor();
  await themeHeading.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1006_profile-shuimo.png' });
  await page.getByRole('button', { name: /Có gì mới/ }).click();
  await page.getByText('Có gì mới trên LTMsav').waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v1006_modal-ota.png' });
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/ota-whats-new.png' });
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await page.getByRole('button', { name: /Huyền Mặc Hoàng Kim|Obsidian Gold/ }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/profile-themes.png' });
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await nav.getByRole('button', { name: /Trang chủ/ }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/home-obsidian-gold.png' });

  assert.equal(errors.length, 0, `Page errors detected: ${errors.join(' | ')}`);
  console.log('verify-v7-ui passed cleanly!');
} finally {
  if (browser) await browser.close();
  server.kill();
}
