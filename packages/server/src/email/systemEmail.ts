// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
// Modified by Sayvo: system emails (invites, password resets) use the clinic's own email settings first.
import type { WithId } from '@medplum/core';
import { normalizeErrorString } from '@medplum/core';
import type { Project } from '@medplum/fhirtypes';
import type Mail from 'nodemailer/lib/mailer';
import type { Repository } from '../fhir/repo';
import { globalLogger } from '../logger';
import { sendEmail } from './email';
import { lookFromProject, renderSystemEmailHtml } from './systemEmailHtml';
import { getProjectSmtpConfig } from './utils';

/**
 * Adds an HTML version to an email that has only plain text, in the look the clinic saved in the app.
 * The plain text stays as it is, for mail programs that do not show HTML.
 * A problem building the HTML never stops the email: it is then sent as plain text.
 * @param options - The nodemailer options. Changed in place.
 * @param project - The clinic's project, if known.
 */
function addHtmlVersion(options: Mail.Options, project: WithId<Project> | undefined): void {
  if (!project || options.html || typeof options.text !== 'string') {
    return;
  }
  try {
    options.html = renderSystemEmailHtml(String(options.subject ?? ''), options.text, lookFromProject(project));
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
 * The email also carries an HTML version in the clinic's look (colors, footer, contact lines) when a project is known.
 * @param repo - The repository to use.
 * @param options - The nodemailer options.
 * @param project - The clinic's project, if known.
 */
export async function sendSystemEmail(repo: Repository, options: Mail.Options, project?: WithId<Project>): Promise<void> {
  addHtmlVersion(options, project);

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
