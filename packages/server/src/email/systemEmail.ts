// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
// Modified by Sayvo: system emails (invites, password resets) use the clinic's own email settings first.
import type { WithId } from '@medplum/core';
import { normalizeErrorString } from '@medplum/core';
import type { Binary, Project } from '@medplum/fhirtypes';
import type Mail from 'nodemailer/lib/mailer';
import type { Repository } from '../fhir/repo';
import { globalLogger } from '../logger';
import { getBinaryStorage } from '../storage/loader';
import { sendEmail } from './email';
import { LOGO_CID, lookFromProject, renderSystemEmailHtml } from './systemEmailHtml';
import { getProjectSmtpConfig } from './utils';

const MAX_LOGO_BYTES = 1_000_000;

/**
 * Reads the clinic's saved logo into memory so it can be attached to the email.
 * The image is held as a buffer, so the fallback to the shared sender can use it again.
 * Any problem (missing, unreadable, too large) means no logo, never a failed email.
 * @param repo - The repository to read the image with.
 * @param reference - The saved logo, such as "Binary/abc123".
 * @returns The inline attachment, or undefined.
 */
async function loadLogo(repo: Repository, reference: string): Promise<Mail.Attachment | undefined> {
  try {
    const binary = await repo.readReference<Binary>({ reference });
    const stream = await getBinaryStorage().readBinary(binary);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of stream) {
      const buf = Buffer.from(chunk);
      size += buf.length;
      if (size > MAX_LOGO_BYTES) {
        return undefined;
      }
      chunks.push(buf);
    }
    return {
      filename: 'logo',
      content: Buffer.concat(chunks),
      contentType: binary.contentType ?? 'image/png',
      cid: LOGO_CID,
      contentDisposition: 'inline',
    };
  } catch (err) {
    globalLogger.warn('Could not read the clinic logo for a system email', { reference, err: normalizeErrorString(err) });
    return undefined;
  }
}

/**
 * Adds an HTML version to an email that has only plain text, in the look the clinic saved in the app.
 * The plain text stays as it is, for mail programs that do not show HTML.
 * A problem building the HTML never stops the email: it is then sent as plain text.
 * @param repo - The repository to read the logo with.
 * @param options - The nodemailer options. Changed in place.
 * @param project - The clinic's project, if known.
 */
async function addHtmlVersion(repo: Repository, options: Mail.Options, project: WithId<Project> | undefined): Promise<void> {
  if (!project || options.html || typeof options.text !== 'string') {
    return;
  }
  try {
    const look = lookFromProject(project);
    const logo = look.logo ? await loadLogo(repo, look.logo) : undefined;
    options.html = renderSystemEmailHtml(String(options.subject ?? ''), options.text, look, !!logo);
    if (logo) {
      options.attachments = [...(Array.isArray(options.attachments) ? options.attachments : []), logo];
    }
  } catch (err) {
    globalLogger.warn('Could not build the HTML version of a system email', {
      projectId: project.id,
      err: normalizeErrorString(err),
    });
  }
}

/**
 * Sends an email that the server itself originates, such as a staff invite or a password reset.
 *
 * Each clinic is its own project. If the clinic saved its own mail server (Settings > Email), the email goes through it.
 * If the clinic has none, the server's shared sender is used. If the clinic's settings fail, for example because a password
 * expired, the shared sender is used so that nobody is locked out of a password reset.
 * The email also carries an HTML version in the clinic's look (colors, footer, contact lines, logo) when a project is known.
 * @param repo - The repository to use.
 * @param options - The nodemailer options.
 * @param project - The clinic's project, if known.
 */
export async function sendSystemEmail(repo: Repository, options: Mail.Options, project?: WithId<Project>): Promise<void> {
  await addHtmlVersion(repo, options, project);

  let clinicSmtp = false;
  if (project) {
    try {
      clinicSmtp = !!getProjectSmtpConfig(project);
    } catch {
      // Saved but incomplete: try it, then fall back below.
      clinicSmtp = true;
    }
  }

  if (!project || !clinicSmtp) {
    await sendEmail(repo, options);
    return;
  }

  try {
    // sendEmail changes the options it is given, so the fallback below starts from an untouched copy.
    await sendEmail(repo, { ...options }, project);
  } catch (err) {
    globalLogger.warn("Clinic email settings failed; using the shared sender", {
      projectId: project.id,
      err: normalizeErrorString(err),
    });
    await sendEmail(repo, options);
  }
}
