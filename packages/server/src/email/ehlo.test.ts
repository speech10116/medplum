// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { getEhloName } from './ehlo';

describe('getEhloName', () => {
  const original = process.env.SMTP_EHLO_NAME;

  beforeEach(() => {
    delete process.env.SMTP_EHLO_NAME;
  });

  afterAll(() => {
    if (original === undefined) {
      delete process.env.SMTP_EHLO_NAME;
    } else {
      process.env.SMTP_EHLO_NAME = original;
    }
  });

  test('uses the environment variable first', () => {
    process.env.SMTP_EHLO_NAME = ' mail.example.com ';
    expect(getEhloName('Sender <a@other.org>')).toBe('mail.example.com');
  });

  test('uses the domain of a plain address', () => {
    expect(getEhloName('contactus@Example.COM')).toBe('example.com');
  });

  test('uses the domain of a name and address', () => {
    expect(getEhloName('"Example Clinic" <contactus@example.com>')).toBe('example.com');
  });

  test('returns nothing when there is no usable sender', () => {
    expect(getEhloName(undefined)).toBeUndefined();
    expect(getEhloName({ name: 'x', address: 'a@b.com' })).toBeUndefined();
    expect(getEhloName('not an address')).toBeUndefined();
  });
});
