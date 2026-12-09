// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
// Added by Sayvo: an HTML version of the emails the server sends itself (staff invites, password resets), in the look the
// clinic saved in the app (Settings > Email). The look is stored in the project's settings. Fake data only.
import type { Project } from '@medplum/fhirtypes';

export const DEFAULT_ACCENT = '#1f6f8b';
export const DEFAULT_TITLE = '#1f4e79';
export const DEFAULT_PAGE = '#eef3f6';
export const DEFAULT_FOOTER =
  'This message was sent by the clinic above. If you were not expecting it, please ignore it or call the clinic.';
export const LOGO_CID = 'clinic-logo';
const FOOTER_MAX = 300;

export interface SystemEmailLook {
  readonly accent: string;
  readonly titleColor: string;
  readonly pageColor: string;
  readonly showContact: boolean;
  readonly footer: string;
  readonly clinicName: string;
  readonly lines: string[];
  // "Binary/abc123" for the saved logo image, or empty.
  readonly logo: string;
}

const isHex = (s: string): boolean => /^#[0-9a-fA-F]{6}$/.test(s);
const isBinaryPath = (s: string): boolean => /^Binary\/[A-Za-z0-9._-]+$/.test(s);
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Control characters could break the layout, so they are removed from every piece of text.
const clean = (s: string, max: number): string => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const SAFE_URL = /^https?:\/\/[^\s"'<>]+$/;

/**
 * Reads the clinic's saved email look from its project settings. Anything missing or invalid falls back to the standard look.
 * @param project - The clinic's project.
 * @returns The look to use.
 */
export function lookFromProject(project: Pick<Project, 'name' | 'setting'>): SystemEmailLook {
  const settings = project.setting ?? [];
  const find = (name: string): (typeof settings)[number] | undefined => settings.find((s) => s.name === name);
  const text = (name: string): string => find(name)?.valueString ?? '';
  const color = (name: string, fallback: string): string => {
    const v = text(name);
    return isHex(v) ? v : fallback;
  };
  const logo = text('emailLogo');
  return {
    accent: color('emailAccent', DEFAULT_ACCENT),
    titleColor: color('emailTitleColor', DEFAULT_TITLE),
    pageColor: color('emailPageColor', DEFAULT_PAGE),
    showContact: find('emailShowContact')?.valueBoolean !== false,
    footer: text('emailFooter').slice(0, FOOTER_MAX),
    clinicName: text('emailClinicName') || project.name || '',
    lines: text('emailContact')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6),
    logo: isBinaryPath(logo) ? logo : '',
  };
}

// Web addresses inside a sentence become links. The text has already been escaped.
function linkify(escaped: string, accent: string): string {
  return escaped.replace(/https?:\/\/[^\s<>"']+/g, (match) => {
    const url = match.replace(/[.,;:)]+$/, '');
    const tail = match.slice(url.length);
    return `<a href="${url}" style="color:${accent};">${url}</a>${tail}`;
  });
}

/**
 * Turns an email's plain text into a styled HTML email. Paragraphs are separated by blank lines.
 * A paragraph that is only a web address becomes a button.
 * @param subject - The email subject, used as the heading.
 * @param text - The plain text of the email.
 * @param look - The clinic's look.
 * @param withLogo - True when the logo image is attached to the email as cid:clinic-logo.
 * @returns The HTML.
 */
export function renderSystemEmailHtml(subject: string, text: string, look: SystemEmailLook, withLogo = false): string {
  const { accent, titleColor: title, pageColor: page } = look;
  const clinic = clean(look.clinicName, 80) || 'Sayvo';
  const logoRow = withLogo
    ? `<tr><td align="center" style="padding:28px 24px 20px 24px;background:#ffffff;"><img src="cid:${LOGO_CID}" alt="${esc(clinic)}" width="200" style="display:block;margin:0 auto;border:0;max-width:200px;height:auto;"></td></tr>`
    : '';
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 30);
  const body = paragraphs
    .map((p) => {
      if (SAFE_URL.test(p)) {
        return `<p style="margin:0 0 8px 0;"><a href="${esc(p)}" style="display:inline-block;padding:12px 24px;background:${accent};color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;font-size:15px;">Continue</a></p>
<p style="margin:0 0 20px 0;font-size:12px;line-height:1.4;color:#667780;word-break:break-all;">Or copy this link: ${esc(p)}</p>`;
      }
      const lines = p
        .split('\n')
        .map((l) => linkify(esc(clean(l, 600)), accent))
        .join('<br>');
      return `<p style="margin:0 0 16px 0;">${lines}</p>`;
    })
    .join('\n');
  const contact = look.showContact ? look.lines.map((l) => `<br>${esc(clean(l, 160))}`).join('') : '';
  const footerText = clean(look.footer, FOOTER_MAX) || DEFAULT_FOOTER;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(clean(subject, 150))}</title>
</head>
<body style="margin:0;padding:0;background:${page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${page};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#333333;">
      ${logoRow}
      <tr><td style="height:5px;background:${accent};font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:28px 32px 8px 32px;"><h1 style="margin:0;font-size:24px;line-height:1.3;color:${title};font-family:Arial,Helvetica,sans-serif;">${esc(clean(subject, 150))}</h1></td></tr>
      <tr><td style="padding:12px 32px 24px 32px;font-size:16px;line-height:1.6;color:#333333;">
${body}
      </td></tr>
      <tr><td style="padding:20px 32px;background:#f6f9fb;border-top:1px solid #dfe8ee;font-size:13px;line-height:1.5;color:#667780;text-align:center;">
        <strong style="color:${title};">${esc(clinic)}</strong>${contact}<br><span style="font-size:12px;">${esc(footerText)}</span>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}
