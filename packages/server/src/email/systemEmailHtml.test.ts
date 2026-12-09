// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { lookFromProject, renderSystemEmailHtml } from './systemEmailHtml';

describe('system email HTML', () => {
  const standard = lookFromProject({ name: 'Downriver Speech Clinic', setting: [] });

  test('uses the standard look and the project name when nothing is saved', () => {
    const html = renderSystemEmailHtml('Welcome to Sayvo', 'Hello', standard);
    expect(html).toContain('#1f6f8b');
    expect(html).toContain('Downriver Speech Clinic');
    expect(html).toContain('Welcome to Sayvo');
  });

  test('reads saved colors and ignores invalid ones', () => {
    const look = lookFromProject({
      name: 'Clinic',
      setting: [
        { name: 'emailAccent', valueString: '#112233' },
        { name: 'emailTitleColor', valueString: 'red' },
      ],
    });
    const html = renderSystemEmailHtml('Hi', 'Hello', look);
    expect(html).toContain('#112233');
    expect(html).not.toContain('color:red');
    expect(html).toContain('#1f4e79');
  });

  test('turns a link on its own line into a button', () => {
    const html = renderSystemEmailHtml('Hi', 'Hello\n\nhttps://app.example.com/setpassword/1/2\n\nThanks', standard);
    expect(html).toContain('href="https://app.example.com/setpassword/1/2"');
    expect(html).toContain('Continue');
  });

  test('escapes markup in the text', () => {
    const html = renderSystemEmailHtml('Hi', '<script>alert(1)</script>', standard);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  test('does not link unsafe addresses', () => {
    const html = renderSystemEmailHtml('Hi', 'javascript:alert(1)', standard);
    expect(html).not.toContain('href="javascript');
  });

  test('shows contact lines only when switched on', () => {
    const setting = [{ name: 'emailContact', valueString: '123 Main St' }];
    const on = lookFromProject({ name: 'Clinic', setting });
    const off = lookFromProject({ name: 'Clinic', setting: [...setting, { name: 'emailShowContact', valueBoolean: false }] });
    expect(renderSystemEmailHtml('Hi', 'Hello', on)).toContain('123 Main St');
    expect(renderSystemEmailHtml('Hi', 'Hello', off)).not.toContain('123 Main St');
  });

  test('shows the logo only when asked and when the saved path is valid', () => {
    const good = lookFromProject({ name: 'Clinic', setting: [{ name: 'emailLogo', valueString: 'Binary/abc-123' }] });
    const bad = lookFromProject({ name: 'Clinic', setting: [{ name: 'emailLogo', valueString: 'https://other.example/x.png' }] });
    expect(good.logo).toBe('Binary/abc-123');
    expect(bad.logo).toBe('');
    expect(renderSystemEmailHtml('Hi', 'Hello', good, true)).toContain('src="cid:clinic-logo"');
    expect(renderSystemEmailHtml('Hi', 'Hello', good)).not.toContain('cid:clinic-logo');
  });
});
