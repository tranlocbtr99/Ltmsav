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

  browser = await chromium.launch({ headless: true });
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
    }
  }

  // Light mode interactive flow checks
  await page.evaluate(() => document.documentElement.classList.remove('dark'));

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

  // 6. Painterly Cửu Vĩ & Bạch Long with 8 distinct evolution stages (Lv.1 → Lv.8)
  await nav.getByRole('button', { name: /Kế hoạch/ }).click();
  await page.getByRole('group', { name: 'Phân mục kế hoạch' }).getByRole('button', { name: /Hũ \(1\)/ }).click();
  const evoStrip = page.getByRole('group', { name: '8 giai đoạn tiến hóa linh thú' });
  await evoStrip.waitFor();
  assert.equal(await evoStrip.locator('button').count(), 8, 'Expected 8 evolution stage buttons');
  const petArtOk = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img[src^="/art/pet/"]')];
    return { total: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length };
  });
  assert.ok(petArtOk.total >= 9 && petArtOk.loaded === petArtOk.total, `Broken pet art: ${JSON.stringify(petArtOk)}`);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-cuuvi-light.png' });

  // Preview Lv.8 Cửu Vĩ Thần
  await evoStrip.getByRole('button', { name: /Lv\.8/ }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-evo-preview.png' });

  // Switch to Bạch Long & capture Dark mode
  await page.getByRole('button', { name: 'Cài đặt linh thú' }).click();
  await page.getByRole('button', { name: /Bạch Long/ }).click();
  await page.getByRole('button', { name: 'Lưu cài đặt linh thú' }).click();
  await page.waitForTimeout(250);
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForTimeout(200);
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/pet-bachlong-dark.png' });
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
  await page.getByText('Kho giao diện (Theme Studio)').waitFor();
  await page.getByRole('button', { name: /Có gì mới/ }).click();
  await page.getByText('Có gì mới trên LTMsav').waitFor();
  await page.screenshot({ animations: 'disabled', path: 'ui-proof/v7/ota-whats-new.png' });
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await page.getByRole('button', { name: /Obsidian Gold/ }).click();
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
