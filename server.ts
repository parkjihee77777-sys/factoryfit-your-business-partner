import express from "express";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import fs from "fs";
import nodemailer from "nodemailer";
import { rateLimit } from "express-rate-limit";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import type { App, AppOptions, ServiceAccount } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIREBASE_ADMIN_APP_NAME = "factoryfit-admin";
const FIREBASE_ADMIN_INIT_TIMEOUT_MS = 5000;

loadEnvironmentFiles();

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface FirebaseAdminError {
  code: string;
  message: string;
  details?: string;
  hint?: string;
}

interface FirebaseAdminState {
  ready: boolean;
  app: App | null;
  db: Firestore | null;
  projectId: string | null;
  databaseId: string;
  credentialSource: string;
  emulatorHost: string | null;
  initError: FirebaseAdminError | null;
}

interface FirebaseAdminManager {
  getState: (options?: { forceRefresh?: boolean }) => Promise<FirebaseAdminState>;
}

interface ApiErrorPayload {
  success: false;
  error: string;
  message: string;
  code?: string;
  details?: string;
  hint?: string;
  context?: Record<string, string | boolean | null>;
}

interface BookingBlackoutSummary {
  date: string;
  reason: string;
}

interface PublicBookingBankTransferConfig {
  enabled: boolean;
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  notice: string | null;
  unavailableMessage: string;
}

interface PublicBookingBackendConfig {
  ready: boolean;
  code: string | null;
  message: string | null;
  hint: string | null;
}

interface PublicBookingBaseConfig {
  consultationPrice: number;
  bankTransfer: PublicBookingBankTransferConfig;
}

interface PublicBookingConfig extends PublicBookingBaseConfig {
  backend: PublicBookingBackendConfig;
}

type NotificationStage =
  | "APPLICATION_ADMIN"
  | "BANK_TRANSFER_ADMIN"
  | "BANK_TRANSFER_CUSTOMER"
  | "PAYMENT_CONFIRM_ADMIN"
  | "PAYMENT_CONFIRM_CUSTOMER";

const RESERVED_BOOKING_STATUSES = new Set(["confirmed", "pending", "bank_transfer_pending"]);

function loadEnvironmentFiles() {
  for (const fileName of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), fileName);
    if (fs.existsSync(filePath)) {
      dotenv.config({ path: filePath, override: true });
    }
  }
}

function readFirebaseAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(__dirname, "firebase-applet-config.json");

  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8")) as FirebaseAppletConfig;
  } catch (error) {
    console.error(">>> [SERVER] Failed to read firebase-applet-config.json:", error);
    return {};
  }
}

function pickFirstString(...values: Array<string | undefined | null>): string | undefined {
  return values.find((value) => typeof value === "string" && value.trim().length > 0)?.trim();
}

function getConfiguredAdminEmails() {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function normalizePrivateKey(value: string | undefined): string | undefined {
  return value ? value.replace(/\\n/g, "\n") : value;
}

function createPublicBookingConfig(): PublicBookingBaseConfig {
  const consultationPrice = Number(process.env.VITE_CONSULTATION_PRICE) || 70000;
  const bankName = pickFirstString(
    process.env.BOOKING_BANK_NAME,
    process.env.BANK_NAME,
    process.env.BANK_ACCOUNT_BANK,
  ) || null;
  const accountNumber = pickFirstString(
    process.env.BOOKING_BANK_ACCOUNT_NUMBER,
    process.env.BANK_ACCOUNT_NUMBER,
  ) || null;
  const accountHolder = pickFirstString(
    process.env.BOOKING_BANK_ACCOUNT_HOLDER,
    process.env.BANK_ACCOUNT_HOLDER,
    process.env.BANK_HOLDER,
  ) || null;
  const notice =
    pickFirstString(process.env.BOOKING_BANK_NOTICE, process.env.BANK_TRANSFER_NOTICE) ||
    "입금자명은 예약자명과 동일하게 입력해 주세요.";
  const enabled = Boolean(bankName && accountNumber && accountHolder);

  return {
    consultationPrice,
    bankTransfer: {
      enabled,
      bankName: enabled ? bankName : null,
      accountNumber: enabled ? accountNumber : null,
      accountHolder: enabled ? accountHolder : null,
      notice: enabled ? notice : null,
      unavailableMessage: enabled
        ? ""
        : "현재 입금 계좌 안내 준비 중입니다. 잠시 후 다시 시도해 주세요.",
    },
  };
}

function buildPublicBookingConfig(
  baseConfig: PublicBookingBaseConfig,
  adminState: FirebaseAdminState,
): PublicBookingConfig {
  return {
    ...baseConfig,
    backend: {
      ready: adminState.ready,
      code: adminState.ready ? null : adminState.initError?.code || "FIREBASE_ADMIN_UNAVAILABLE",
      message:
        adminState.ready
          ? null
          : adminState.initError?.message ||
            "예약 서버 연결을 준비 중입니다. 잠시 후 다시 시도해 주세요.",
      hint: adminState.ready ? null : adminState.initError?.hint || null,
    },
  };
}

interface MailField {
  label: string;
  value: unknown;
}

interface MailSection {
  title: string;
  paragraphs?: string[];
  fields?: MailField[];
}

interface MailMessageInput {
  to: string | string[];
  subject: string;
  intro: string[];
  sections: MailSection[];
  footer?: string[];
  replyTo?: string;
}

interface MailerState {
  transporter: nodemailer.Transporter | null;
  from: string | null;
  replyTo: string | null;
  transportLabel: string;
  configError: string | null;
}

interface NotificationDispatchResult {
  delivered: boolean;
  warning: "MAIL_CONFIG_MISSING" | "MAIL_RECIPIENT_MISSING" | "MAIL_SEND_FAILED" | null;
}

interface NotificationContactContext {
  customerName: string | null;
  customerEmail: string | null;
  customerContact: string | null;
  companyName: string | null;
  productName: string | null;
  description: string | null;
  referenceUrl: string | null;
  referenceFileName: string | null;
  referenceFileUrl: string | null;
}

interface ApplicationLookupResult {
  firestoreId: string;
  data: Record<string, unknown>;
}

const EMAIL_ADDRESS_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const CONSULTATION_SERVICE_NAME = "FactoryFit 제조 상담";
let cachedMailerState: MailerState | null = null;

function parseBooleanEnv(value: string | undefined, defaultValue = false) {
  if (typeof value !== "string") {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return defaultValue;
  }

  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getOptionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function normalizeEmailAddress(value: unknown): string | null {
  const email = getOptionalString(value);
  if (!email) {
    return null;
  }

  if (email.toLowerCase() === "anonymous") {
    return null;
  }

  return EMAIL_ADDRESS_REGEX.test(email) ? email : null;
}

function splitEmailList(...values: Array<string | undefined | null>) {
  const uniqueEmails = new Set<string>();

  for (const value of values) {
    if (!value) {
      continue;
    }

    for (const entry of value.split(",")) {
      const email = normalizeEmailAddress(entry);
      if (email) {
        uniqueEmails.add(email);
      }
    }
  }

  return Array.from(uniqueEmails);
}

function getNotificationRecipientEmails() {
  return splitEmailList(
    process.env.SMTP_ADMIN_EMAIL,
    process.env.ADMIN_EMAILS,
    process.env.NOTIFICATION_EMAIL,
  );
}

function formatMailValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "-";
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : "-";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value.toLocaleString() : "-";
  }

  if (typeof value === "boolean") {
    return value ? "예" : "아니오";
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.map((entry) => formatMailValue(entry)).join(", ") : "-";
  }

  if (isPlainRecord(value)) {
    return JSON.stringify(value);
  }

  return String(value);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatHtmlValue(value: unknown) {
  return escapeHtml(formatMailValue(value)).replace(/\n/g, "<br />");
}

function buildMailText(message: Omit<MailMessageInput, "to" | "replyTo" | "subject">) {
  const lines: string[] = [];

  if (message.intro.length > 0) {
    lines.push(...message.intro, "");
  }

  for (const section of message.sections) {
    lines.push(`[${section.title}]`);

    if (section.paragraphs?.length) {
      lines.push(...section.paragraphs);
    }

    if (section.fields?.length) {
      lines.push(...section.fields.map((field) => `${field.label}: ${formatMailValue(field.value)}`));
    }

    lines.push("");
  }

  if (message.footer?.length) {
    lines.push(...message.footer);
  }

  return lines.join("\n").trim();
}

function buildMailHtml(subject: string, message: Omit<MailMessageInput, "to" | "replyTo" | "subject">) {
  const introHtml = message.intro
    .map((paragraph) => `<p style="margin:0 0 12px;line-height:1.6;">${escapeHtml(paragraph)}</p>`)
    .join("");

  const sectionsHtml = message.sections
    .map((section) => {
      const paragraphsHtml = (section.paragraphs || [])
        .map((paragraph) => `<p style="margin:0 0 10px;line-height:1.6;">${escapeHtml(paragraph)}</p>`)
        .join("");
      const fieldsHtml = (section.fields || [])
        .map(
          (field) => `
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f8fafc;font-weight:700;white-space:nowrap;">${escapeHtml(field.label)}</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;">${formatHtmlValue(field.value)}</td>
            </tr>`,
        )
        .join("");

      return `
        <section style="margin:0 0 24px;">
          <h2 style="margin:0 0 12px;font-size:16px;">${escapeHtml(section.title)}</h2>
          ${paragraphsHtml}
          ${
            fieldsHtml
              ? `<table style="width:100%;border-collapse:collapse;font-size:14px;">${fieldsHtml}</table>`
              : ""
          }
        </section>`;
    })
    .join("");

  const footerHtml = (message.footer || [])
    .map((paragraph) => `<p style="margin:0 0 8px;line-height:1.6;color:#6b7280;font-size:12px;">${escapeHtml(paragraph)}</p>`)
    .join("");

  return `<!doctype html>
<html lang="ko">
  <body style="margin:0;padding:24px;background:#f3f4f6;color:#111827;font-family:Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;">
    <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;padding:32px;">
      <h1 style="margin:0 0 20px;font-size:24px;">${escapeHtml(subject)}</h1>
      ${introHtml}
      ${sectionsHtml}
      ${footerHtml}
    </div>
  </body>
</html>`;
}

function getMailFailureDetail(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (isPlainRecord(error) && typeof error.code === "string") {
    return error.code;
  }

  return String(error);
}

function createMailerState(): MailerState {
  const mailFrom = pickFirstString(process.env.SMTP_FROM, process.env.MAIL_FROM);
  const mailReplyTo = pickFirstString(process.env.SMTP_REPLY_TO, process.env.MAIL_REPLY_TO) || null;
  const useJsonTransport = parseBooleanEnv(process.env.MAIL_JSON_TRANSPORT);

  if (!mailFrom) {
    return {
      transporter: null,
      from: null,
      replyTo: mailReplyTo,
      transportLabel: "disabled",
      configError: "SMTP_FROM or MAIL_FROM is not configured.",
    };
  }

  if (useJsonTransport) {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      from: mailFrom,
      replyTo: mailReplyTo,
      transportLabel: "jsonTransport",
      configError: null,
    };
  }

  const mailHost = pickFirstString(process.env.SMTP_HOST, process.env.MAIL_HOST);
  const rawMailPort = pickFirstString(process.env.SMTP_PORT, process.env.MAIL_PORT);
  const mailUser = pickFirstString(process.env.SMTP_USER, process.env.MAIL_USER);
  const mailPass = pickFirstString(process.env.SMTP_PASS, process.env.MAIL_PASS);

  if (!mailHost || !rawMailPort) {
    return {
      transporter: null,
      from: mailFrom,
      replyTo: mailReplyTo,
      transportLabel: "disabled",
      configError: "SMTP_HOST or MAIL_HOST is not configured.",
    };
  }

  const mailPort = Number(rawMailPort);
  if (!Number.isInteger(mailPort) || mailPort <= 0) {
    return {
      transporter: null,
      from: mailFrom,
      replyTo: mailReplyTo,
      transportLabel: "disabled",
      configError: "SMTP_PORT or MAIL_PORT must be a positive integer.",
    };
  }

  if ((mailUser && !mailPass) || (!mailUser && mailPass)) {
    return {
      transporter: null,
      from: mailFrom,
      replyTo: mailReplyTo,
      transportLabel: "disabled",
      configError: "SMTP_USER and SMTP_PASS must be configured together.",
    };
  }

  const secureEnv = pickFirstString(process.env.SMTP_SECURE, process.env.MAIL_SECURE);
  const secure = secureEnv ? parseBooleanEnv(secureEnv) : mailPort === 465;

  return {
    transporter: nodemailer.createTransport({
      host: mailHost,
      port: mailPort,
      secure,
      auth: mailUser && mailPass ? { user: mailUser, pass: mailPass } : undefined,
      requireTLS: parseBooleanEnv(process.env.MAIL_REQUIRE_TLS),
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    }),
    from: mailFrom,
    replyTo: mailReplyTo,
    transportLabel: `${mailHost}:${mailPort}${secure ? ":secure" : ":smtp"}`,
    configError: null,
  };
}

function getMailerState() {
  if (!cachedMailerState) {
    cachedMailerState = createMailerState();
  }

  return cachedMailerState;
}

async function sendMailBestEffort(stage: NotificationStage, message: MailMessageInput): Promise<NotificationDispatchResult> {
  const recipients = (Array.isArray(message.to) ? message.to : [message.to])
    .map((email) => normalizeEmailAddress(email))
    .filter((email): email is string => Boolean(email));

  if (recipients.length === 0) {
    console.warn(`>>> [${stage}_MAIL_SKIP] Missing recipient email.`);
    return {
      delivered: false,
      warning: "MAIL_RECIPIENT_MISSING",
    };
  }

  const mailerState = getMailerState();
  if (!mailerState.transporter || !mailerState.from) {
    console.warn(`>>> [${stage}_MAIL_SKIP] ${mailerState.configError || "Mail transporter is not configured."}`);
    return {
      delivered: false,
      warning: "MAIL_CONFIG_MISSING",
    };
  }

  try {
    const info = await mailerState.transporter.sendMail({
      from: mailerState.from,
      to: recipients.join(", "),
      replyTo: message.replyTo || mailerState.replyTo || undefined,
      subject: message.subject,
      text: buildMailText(message),
      html: buildMailHtml(message.subject, message),
    });

    const acceptedCount = Array.isArray(info.accepted) ? info.accepted.length : 0;
    console.log(
      `>>> [${stage}_MAIL_SUCCESS] transport=${mailerState.transportLabel} recipients=${acceptedCount || recipients.length}`,
    );

    return {
      delivered: true,
      warning: null,
    };
  } catch (error) {
    console.warn(`>>> [${stage}_MAIL_FAIL] ${getMailFailureDetail(error)}`);
    return {
      delivered: false,
      warning: "MAIL_SEND_FAILED",
    };
  }
}

function buildDefaultMailFooter() {
  return [
    "이 메일은 FactoryFit 서버에서 자동 발송되었습니다.",
  ];
}

function formatScheduleSummary(date: unknown, time: unknown) {
  const dateText = getOptionalString(date);
  const timeText = getOptionalString(time);

  if (dateText && timeText) {
    return `${dateText} ${timeText}`;
  }

  return dateText || timeText || "-";
}

function formatCurrencyLabel(amount: unknown) {
  const numericAmount = Number(amount);
  return Number.isFinite(numericAmount) ? `${numericAmount.toLocaleString()}원` : "-";
}

function formatInvoiceRequestLabel(invoiceType: unknown, invoiceData: unknown) {
  const normalizedType = getOptionalString(invoiceType) || "none";

  if (normalizedType === "cash") {
    const phone = isPlainRecord(invoiceData) ? getOptionalString(invoiceData.phone) : null;
    return phone ? `현금영수증 (${phone})` : "현금영수증";
  }

  if (normalizedType === "tax") {
    if (isPlainRecord(invoiceData)) {
      const bizName = getOptionalString(invoiceData.bizName);
      const bizNumber = getOptionalString(invoiceData.bizNumber);
      if (bizName && bizNumber) {
        return `세금계산서 (${bizName} / ${bizNumber})`;
      }
    }
    return "세금계산서";
  }

  return "증빙 요청 없음";
}

function formatServicePlanLabel(productName: string | null) {
  return productName ? `${CONSULTATION_SERVICE_NAME} / ${productName}` : CONSULTATION_SERVICE_NAME;
}

function extractNotificationContactContext(source: Record<string, unknown> | undefined): NotificationContactContext {
  return {
    customerName: getOptionalString(source?.customerName) || getOptionalString(source?.name),
    customerEmail:
      normalizeEmailAddress(source?.customerEmail) ||
      normalizeEmailAddress(source?.email) ||
      normalizeEmailAddress(source?.userEmail),
    customerContact: getOptionalString(source?.customerContact) || getOptionalString(source?.contact),
    companyName: getOptionalString(source?.customerCompany) || getOptionalString(source?.company),
    productName: getOptionalString(source?.productName) || getOptionalString(source?.product),
    description: getOptionalString(source?.description),
    referenceUrl: getOptionalString(source?.referenceUrl),
    referenceFileName: getOptionalString(source?.referenceFileName),
    referenceFileUrl: getOptionalString(source?.referenceFileUrl),
  };
}

function mergeNotificationContactContexts(
  primary: NotificationContactContext,
  fallback: NotificationContactContext,
): NotificationContactContext {
  return {
    customerName: primary.customerName || fallback.customerName,
    customerEmail: primary.customerEmail || fallback.customerEmail,
    customerContact: primary.customerContact || fallback.customerContact,
    companyName: primary.companyName || fallback.companyName,
    productName: primary.productName || fallback.productName,
    description: primary.description || fallback.description,
    referenceUrl: primary.referenceUrl || fallback.referenceUrl,
    referenceFileName: primary.referenceFileName || fallback.referenceFileName,
    referenceFileUrl: primary.referenceFileUrl || fallback.referenceFileUrl,
  };
}

async function findApplicationById(db: Firestore, applicationId: string): Promise<ApplicationLookupResult | null> {
  const snapshot = await db.collection("applications").where("id", "==", applicationId).limit(1).get();

  if (snapshot.empty) {
    return null;
  }

  const doc = snapshot.docs[0];
  return {
    firestoreId: doc.id,
    data: doc.data() as Record<string, unknown>,
  };
}

function createApplicationAdminMailMessage(payload: {
  applicationId: string;
  firestoreId?: string;
  totalScore?: number;
  status?: string;
  formData: Record<string, unknown>;
}) {
  const contact = extractNotificationContactContext(payload.formData);
  const subjectCompany = contact.companyName || contact.customerName || payload.applicationId;

  return {
    to: getNotificationRecipientEmails(),
    replyTo: contact.customerEmail || undefined,
    subject: `[FactoryFit] 신규 신청서 접수: ${subjectCompany}`,
    intro: ["FactoryFit 신규 신청서가 접수되었습니다."],
    sections: [
      {
        title: "신청자 정보",
        fields: [
          { label: "신청자 이름", value: contact.customerName },
          { label: "회사명", value: contact.companyName },
          { label: "연락처", value: contact.customerContact },
          { label: "이메일", value: contact.customerEmail },
        ],
      },
      {
        title: "신청 내용 요약",
        fields: [
          { label: "제품명", value: contact.productName },
          { label: "상세 설명", value: contact.description },
          { label: "희망 타겟 단가", value: payload.formData.targetPrice },
          { label: "희망 발주 수량", value: payload.formData.moq },
        ],
      },
      {
        title: "참조 정보",
        fields: [
          { label: "참고 URL", value: contact.referenceUrl },
          { label: "참고 파일명", value: contact.referenceFileName },
          { label: "참고 파일 URL", value: contact.referenceFileUrl },
        ],
      },
      {
        title: "접수 메타",
        fields: [
          { label: "신청서 ID", value: payload.applicationId },
          { label: "Firestore ID", value: payload.firestoreId },
          { label: "분석 점수", value: payload.totalScore },
          { label: "상태", value: payload.status },
        ],
      },
    ],
    footer: buildDefaultMailFooter(),
  } satisfies MailMessageInput;
}

function createBankTransferAdminMailMessage(payload: {
  applicationId: string;
  bookingId: string;
  orderId: string;
  date: string;
  time: string;
  amount: number;
  invoiceType: unknown;
  invoiceData: unknown;
  contact: NotificationContactContext;
}) {
  return {
    to: getNotificationRecipientEmails(),
    replyTo: payload.contact.customerEmail || undefined,
    subject: `[FactoryFit] 무통장입금 예약 접수: ${payload.applicationId}`,
    intro: ["무통장입금 예약이 접수되었습니다. 현재 상태는 입금 대기입니다."],
    sections: [
      {
        title: "예약 정보",
        fields: [
          { label: "예약 서비스/플랜", value: formatServicePlanLabel(payload.contact.productName) },
          { label: "예약 일시", value: formatScheduleSummary(payload.date, payload.time) },
          { label: "결제 금액", value: formatCurrencyLabel(payload.amount) },
          { label: "예약 상태", value: "입금 대기" },
          { label: "증빙 요청", value: formatInvoiceRequestLabel(payload.invoiceType, payload.invoiceData) },
        ],
      },
      {
        title: "예약자 정보",
        fields: [
          { label: "예약자명", value: payload.contact.customerName },
          { label: "회사명", value: payload.contact.companyName },
          { label: "연락처", value: payload.contact.customerContact },
          { label: "이메일", value: payload.contact.customerEmail },
        ],
      },
      {
        title: "관리용 식별 정보",
        fields: [
          { label: "신청서 ID", value: payload.applicationId },
          { label: "예약 문서 ID", value: payload.bookingId },
          { label: "주문 ID", value: payload.orderId },
        ],
      },
    ],
    footer: buildDefaultMailFooter(),
  } satisfies MailMessageInput;
}

function createBankTransferCustomerMailMessage(payload: {
  to: string;
  customerName: string | null;
  date: string;
  time: string;
  amount: number;
  orderId: string;
  productName: string | null;
  bankTransfer: PublicBookingBankTransferConfig;
}) {
  return {
    to: payload.to,
    subject: `[FactoryFit] 무통장입금 예약 접수 안내`,
    intro: [
      `${payload.customerName || "고객"}님, FactoryFit 상담 예약이 접수되었습니다.`,
      "아래 계좌로 상담비 입금 후 예약 확정 안내를 기다려 주세요.",
    ],
    sections: [
      {
        title: "예약 정보",
        fields: [
          { label: "예약자명", value: payload.customerName },
          { label: "예약 서비스/플랜", value: formatServicePlanLabel(payload.productName) },
          { label: "예약 일시", value: formatScheduleSummary(payload.date, payload.time) },
          { label: "결제 금액", value: formatCurrencyLabel(payload.amount) },
          { label: "주문 ID", value: payload.orderId },
        ],
      },
      {
        title: "무통장입금 안내",
        fields: [
          { label: "은행명", value: payload.bankTransfer.bankName },
          { label: "계좌번호", value: payload.bankTransfer.accountNumber },
          { label: "예금주", value: payload.bankTransfer.accountHolder },
          { label: "입금 시 유의사항", value: payload.bankTransfer.notice },
        ],
      },
    ],
    footer: [
      "입금 확인 후 예약 확정 메일을 보내드립니다.",
      ...buildDefaultMailFooter(),
    ],
  } satisfies MailMessageInput;
}

function createPaymentConfirmAdminMailMessage(payload: {
  applicationId: string;
  bookingId: string;
  orderId: string;
  date: string | null;
  time: string | null;
  amount: unknown;
  paymentMethod: unknown;
  contact: NotificationContactContext;
}) {
  return {
    to: getNotificationRecipientEmails(),
    replyTo: payload.contact.customerEmail || undefined,
    subject: `[FactoryFit] 카드결제 예약 확정: ${payload.applicationId}`,
    intro: ["카드결제가 완료되어 상담 예약이 확정되었습니다."],
    sections: [
      {
        title: "예약 확정 정보",
        fields: [
          { label: "예약 서비스/플랜", value: formatServicePlanLabel(payload.contact.productName) },
          { label: "예약 일시", value: formatScheduleSummary(payload.date, payload.time) },
          { label: "결제 금액", value: formatCurrencyLabel(payload.amount) },
          { label: "결제 수단", value: payload.paymentMethod || "CARD" },
          { label: "예약 상태", value: "예약 확정" },
        ],
      },
      {
        title: "예약자 정보",
        fields: [
          { label: "예약자명", value: payload.contact.customerName },
          { label: "회사명", value: payload.contact.companyName },
          { label: "연락처", value: payload.contact.customerContact },
          { label: "이메일", value: payload.contact.customerEmail },
        ],
      },
      {
        title: "관리용 식별 정보",
        fields: [
          { label: "신청서 ID", value: payload.applicationId },
          { label: "예약 문서 ID", value: payload.bookingId },
          { label: "주문 ID", value: payload.orderId },
        ],
      },
    ],
    footer: buildDefaultMailFooter(),
  } satisfies MailMessageInput;
}

function createPaymentConfirmCustomerMailMessage(payload: {
  to: string;
  customerName: string | null;
  date: string | null;
  time: string | null;
  amount: unknown;
  orderId: string;
  productName: string | null;
}) {
  return {
    to: payload.to,
    subject: `[FactoryFit] 예약 확정 안내`,
    intro: [
      `${payload.customerName || "고객"}님, 카드결제가 완료되어 상담 예약이 확정되었습니다.`,
      "아래 예약 정보를 확인해 주세요.",
    ],
    sections: [
      {
        title: "예약 확정 정보",
        fields: [
          { label: "예약자명", value: payload.customerName },
          { label: "예약 서비스/플랜", value: formatServicePlanLabel(payload.productName) },
          { label: "예약 일시", value: formatScheduleSummary(payload.date, payload.time) },
          { label: "결제 금액", value: formatCurrencyLabel(payload.amount) },
          { label: "주문 ID", value: payload.orderId },
          { label: "결제 상태", value: "결제 완료" },
          { label: "예약 상태", value: "예약 확정" },
        ],
      },
      {
        title: "안내 사항",
        paragraphs: [
          "상담 일정 변경이 필요하시면 회신 또는 운영 채널로 미리 알려 주세요.",
          "상담 전 참고 자료를 정리해 두시면 진행이 더 원활합니다.",
        ],
      },
    ],
    footer: buildDefaultMailFooter(),
  } satisfies MailMessageInput;
}

function parseServiceAccountJson(rawJson: string, source: string): ServiceAccount {
  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new Error(`${source} 값이 올바른 JSON이 아닙니다.`);
  }

  const serviceAccount: ServiceAccount = {
    projectId:
      (typeof parsed.projectId === "string" && parsed.projectId) ||
      (typeof parsed.project_id === "string" && parsed.project_id) ||
      undefined,
    clientEmail:
      (typeof parsed.clientEmail === "string" && parsed.clientEmail) ||
      (typeof parsed.client_email === "string" && parsed.client_email) ||
      undefined,
    privateKey: normalizePrivateKey(
      (typeof parsed.privateKey === "string" && parsed.privateKey) ||
        (typeof parsed.private_key === "string" && parsed.private_key) ||
        undefined,
    ),
  };

  if (!serviceAccount.clientEmail || !serviceAccount.privateKey) {
    throw new Error(`${source} 값에 client_email 또는 private_key가 없습니다.`);
  }

  return serviceAccount;
}

function resolveCredentialSource():
  | { source: string; serviceAccount: ServiceAccount }
  | { source: string; serviceAccount: null } {
  const serviceAccountPath = pickFirstString(
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
  );

  if (serviceAccountPath) {
    const resolvedPath = path.isAbsolute(serviceAccountPath)
      ? serviceAccountPath
      : path.resolve(process.cwd(), serviceAccountPath);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Firebase Admin 서비스 계정 파일을 찾을 수 없습니다: ${resolvedPath}`);
    }

    const rawJson = fs.readFileSync(resolvedPath, "utf8");
    return {
      source: `service-account-path:${resolvedPath}`,
      serviceAccount: parseServiceAccountJson(rawJson, `서비스 계정 파일(${resolvedPath})`),
    };
  }

  const serviceAccountJson = pickFirstString(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
  );

  if (serviceAccountJson) {
    return {
      source: "service-account-json:env",
      serviceAccount: parseServiceAccountJson(serviceAccountJson, "FIREBASE_SERVICE_ACCOUNT_JSON"),
    };
  }

  const serviceAccountBase64 = pickFirstString(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);

  if (serviceAccountBase64) {
    const decodedJson = Buffer.from(serviceAccountBase64, "base64").toString("utf8");
    return {
      source: "service-account-base64:env",
      serviceAccount: parseServiceAccountJson(decodedJson, "FIREBASE_SERVICE_ACCOUNT_BASE64"),
    };
  }

  if (process.env.FIRESTORE_EMULATOR_HOST?.trim()) {
    return {
      source: `firestore-emulator:${process.env.FIRESTORE_EMULATOR_HOST.trim()}`,
      serviceAccount: null,
    };
  }

  return {
    source: process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
      ? `application-default:${process.env.GOOGLE_APPLICATION_CREDENTIALS.trim()}`
      : "application-default",
    serviceAccount: null,
  };
}

function buildFirebaseHint(emulatorHost: string | null) {
  if (emulatorHost) {
    return "Firestore Emulator를 사용하는 경우 에뮬레이터가 실행 중인지와 FIRESTORE_EMULATOR_HOST 값을 확인해 주세요.";
  }

  return "예약 API를 사용하려면 .env 또는 .env.local에 FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_SERVICE_ACCOUNT_BASE64, GOOGLE_APPLICATION_CREDENTIALS 중 하나를 설정해 주세요.";
}

function normalizeFirebaseError(error: unknown): FirebaseAdminError {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const rawCode = typeof (error as { code?: unknown })?.code === "string"
    ? String((error as { code?: string }).code)
    : undefined;

  if (rawMessage.includes("Could not load the default credentials")) {
    return {
      code: "MISSING_FIREBASE_ADMIN_CREDENTIALS",
      message: "Firebase Admin 기본 자격 증명을 읽지 못했습니다.",
      details: rawMessage,
    };
  }

  if (rawMessage.includes("서비스 계정 파일을 찾을 수 없습니다")) {
    return {
      code: "INVALID_FIREBASE_ADMIN_CREDENTIALS",
      message: "Firebase Admin 서비스 계정 파일 경로가 올바르지 않습니다.",
      details: rawMessage,
    };
  }

  if (rawMessage.includes("client_email") || rawMessage.includes("private_key")) {
    return {
      code: "INVALID_FIREBASE_ADMIN_CREDENTIALS",
      message: "Firebase Admin 서비스 계정 값이 올바르지 않습니다.",
      details: rawMessage,
    };
  }

  if (rawMessage.includes("connect ECONNREFUSED")) {
    return {
      code: "FIRESTORE_CONNECTION_FAILED",
      message: "Firestore에 연결하지 못했습니다.",
      details: rawMessage,
    };
  }

  if (rawMessage.includes("FIREBASE_ADMIN_INIT_TIMEOUT")) {
    return {
      code: "FIREBASE_ADMIN_INIT_TIMEOUT",
      message: "Firebase Admin initialization timed out.",
      details: rawMessage,
    };
  }

  return {
    code: rawCode || "FIREBASE_ADMIN_INIT_FAILED",
    message: "Firebase Admin 초기화 또는 Firestore 연결에 실패했습니다.",
    details: rawMessage,
  };
}

async function createFirebaseAdminState(
  firebaseConfig: FirebaseAppletConfig,
): Promise<FirebaseAdminState> {
  const projectId =
    pickFirstString(
      process.env.FIREBASE_PROJECT_ID,
      process.env.GOOGLE_CLOUD_PROJECT,
      process.env.GCLOUD_PROJECT,
      firebaseConfig.projectId,
    ) || null;
  const databaseId =
    pickFirstString(
      process.env.FIREBASE_FIRESTORE_DATABASE_ID,
      process.env.FIRESTORE_DATABASE_ID,
      firebaseConfig.firestoreDatabaseId,
    ) || "(default)";
  const emulatorHost = pickFirstString(process.env.FIRESTORE_EMULATOR_HOST) || null;

  console.log(">>> [SERVER] Firebase Config ProjectId:", projectId || "MISSING");
  console.log(">>> [SERVER] Firebase Config DatabaseId:", databaseId);

  if (!projectId) {
    const initError: FirebaseAdminError = {
      code: "MISSING_FIREBASE_PROJECT_ID",
      message: "Firebase projectId를 찾지 못했습니다.",
      details:
        "firebase-applet-config.json 또는 FIREBASE_PROJECT_ID / GOOGLE_CLOUD_PROJECT / GCLOUD_PROJECT 중 하나가 필요합니다.",
      hint: buildFirebaseHint(emulatorHost),
    };

    console.error(">>> [SERVER] Firebase Admin init failed:", initError.message);
    console.error(">>> [SERVER] Firebase Admin hint:", initError.hint);

    return {
      ready: false,
      app: null,
      db: null,
      projectId,
      databaseId,
      credentialSource: "missing-project-id",
      emulatorHost,
      initError,
    };
  }

  let credentialSource = "application-default";

  try {
    const credential = resolveCredentialSource();
    credentialSource = credential.source;

    const appOptions: AppOptions = { projectId };

    if (credential.serviceAccount) {
      appOptions.credential = cert(credential.serviceAccount);
    } else if (!emulatorHost) {
      appOptions.credential = applicationDefault();
    }

    const existingAdminApp = getApps().find((app) => app.name === FIREBASE_ADMIN_APP_NAME);
    const adminApp = existingAdminApp || initializeApp(appOptions, FIREBASE_ADMIN_APP_NAME);
    const db = getFirestore(adminApp, databaseId);

    await Promise.race([
      db.collection("_admin_healthcheck").limit(1).get(),
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error(`FIREBASE_ADMIN_INIT_TIMEOUT:${FIREBASE_ADMIN_INIT_TIMEOUT_MS}`));
        }, FIREBASE_ADMIN_INIT_TIMEOUT_MS);
      }),
    ]);

    console.log(
      ">>> [SERVER] Firebase Admin Ready:",
      JSON.stringify({
        appName: adminApp.name,
        projectId,
        databaseId,
        credentialSource,
        emulatorHost,
      }),
    );

    return {
      ready: true,
      app: adminApp,
      db,
      projectId,
      databaseId,
      credentialSource,
      emulatorHost,
      initError: null,
    };
  } catch (error) {
    const initError = normalizeFirebaseError(error);
    initError.hint = buildFirebaseHint(emulatorHost);

    console.error(">>> [SERVER] Firebase Admin init failed:", initError.message);
    console.error(">>> [SERVER] Firebase Admin init code:", initError.code);
    if (initError.details) {
      console.error(">>> [SERVER] Firebase Admin init details:", initError.details);
    }
    console.error(">>> [SERVER] Firebase Admin credential source:", credentialSource);
    console.error(">>> [SERVER] Firebase Admin hint:", initError.hint);

    return {
      ready: false,
      app: getApps().find((app) => app.name === FIREBASE_ADMIN_APP_NAME) || null,
      db: null,
      projectId,
      databaseId,
      credentialSource,
      emulatorHost,
      initError,
    };
  }
}

function createFirebaseAdminManager(firebaseConfig: FirebaseAppletConfig): FirebaseAdminManager {
  let currentState: FirebaseAdminState | null = null;
  let pendingState: Promise<FirebaseAdminState> | null = null;

  const loadState = async () => {
    pendingState = createFirebaseAdminState(firebaseConfig)
      .then((state) => {
        currentState = state;
        return state;
      })
      .finally(() => {
        pendingState = null;
      });

    return pendingState;
  };

  return {
    async getState(options = {}) {
      if (pendingState) {
        return pendingState;
      }

      if (options.forceRefresh || !currentState || !currentState.ready) {
        return loadState();
      }

      return currentState;
    },
  };
}

function sendJsonError(
  res: express.Response,
  status: number,
  payload: Omit<ApiErrorPayload, "success">,
) {
  return res.status(status).json({
    success: false,
    ...payload,
  } satisfies ApiErrorPayload);
}

function sendOperationError(
  res: express.Response,
  status: number,
  error: string,
  message: string,
  cause: unknown,
  context?: Record<string, string | boolean | null>,
) {
  const normalized = normalizeFirebaseError(cause);

  return sendJsonError(res, status, {
    error,
    message,
    code: normalized.code,
    details: normalized.details || normalized.message,
    context,
  });
}

function getAdminDbOrRespond(
  res: express.Response,
  adminState: FirebaseAdminState,
  route: string,
): Firestore | null {
  if (adminState.ready && adminState.db) {
    return adminState.db;
  }

  sendJsonError(res, 500, {
    error: "FIREBASE_ADMIN_UNAVAILABLE",
    message: "예약 서버가 Firebase Admin 인증 정보를 읽지 못했습니다.",
    code: adminState.initError?.code,
    details: adminState.initError?.details || adminState.initError?.message,
    hint: adminState.initError?.hint,
    context: {
      route,
      projectId: adminState.projectId,
      databaseId: adminState.databaseId,
      credentialSource: adminState.credentialSource,
      emulatorHost: adminState.emulatorHost,
    },
  });

  return null;
}

function sanitizeObject<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

function getAdminEmailFromRequest(req: express.Request) {
  const headerEmail = pickFirstString(req.header("x-admin-email"));
  const bodyEmail =
    typeof req.body?.email === "string" ? req.body.email : undefined;
  const queryEmail =
    typeof req.query.email === "string" ? req.query.email : undefined;

  return pickFirstString(headerEmail, bodyEmail, queryEmail)?.toLowerCase() || null;
}

function getAdminContextOrRespond(
  req: express.Request,
  res: express.Response,
  adminState: FirebaseAdminState,
  route: string,
) {
  const email = getAdminEmailFromRequest(req);
  if (!email) {
    sendJsonError(res, 401, {
      error: "ADMIN_EMAIL_REQUIRED",
      message: "관리자 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.",
      context: { route },
    });
    return null;
  }

  const adminEmails = getConfiguredAdminEmails();
  if (!adminEmails.includes(email)) {
    sendJsonError(res, 403, {
      error: "ADMIN_FORBIDDEN",
      message: "현재 계정에는 휴무일 관리 권한이 없습니다.",
      details: `email=${email}`,
      context: { route },
    });
    return null;
  }

  const db = getAdminDbOrRespond(res, adminState, route);
  if (!db) {
    return null;
  }

  return {
    db,
    email,
    projectId: adminState.projectId,
    databaseId: adminState.databaseId,
  };
}

function isReservedBookingStatus(status: unknown): boolean {
  return typeof status === "string" && RESERVED_BOOKING_STATUSES.has(status);
}

function isValidMonthKey(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getMonthDateRange(month: string): { startDate: string; endDate: string } {
  if (!isValidMonthKey(month)) {
    throw new Error("INVALID_MONTH_KEY");
  }

  const [year, monthIndex] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, monthIndex - 1, 1));
  const monthEnd = new Date(Date.UTC(year, monthIndex, 0));

  return {
    startDate: formatDateKey(monthStart),
    endDate: formatDateKey(monthEnd),
  };
}

function toBookingBlackoutSummary(
  value: Record<string, unknown> | undefined,
  fallbackDate: string,
): BookingBlackoutSummary {
  const reason =
    typeof value?.reason === "string" && value.reason.trim().length > 0
      ? value.reason.trim()
      : "관리자 휴무일";

  return {
    date:
      typeof value?.date === "string" && value.date.trim().length > 0
        ? value.date.trim()
        : fallbackDate,
    reason,
  };
}

async function findBookingBlackout(db: Firestore, date: string): Promise<BookingBlackoutSummary | null> {
  const blackoutDoc = await db.collection("bookingBlackouts").doc(date).get();

  if (!blackoutDoc.exists) {
    return null;
  }

  return toBookingBlackoutSummary(
    blackoutDoc.data() as Record<string, unknown> | undefined,
    date,
  );
}

async function getMonthlyBookingAvailability(db: Firestore, month: string) {
  const { startDate, endDate } = getMonthDateRange(month);

  const [blackoutSnapshot, bookingSnapshot] = await Promise.all([
    db
      .collection("bookingBlackouts")
      .where("date", ">=", startDate)
      .where("date", "<=", endDate)
      .get(),
    db.collection("bookings").where("date", ">=", startDate).where("date", "<=", endDate).get(),
  ]);

  const bookedSlotsByDate: Record<string, string[]> = {};

  for (const bookingDoc of bookingSnapshot.docs) {
    const booking = bookingDoc.data();
    const bookingDate = typeof booking.date === "string" ? booking.date : null;
    const bookingTime = typeof booking.time === "string" ? booking.time : null;

    if (!bookingDate || !bookingTime || !isReservedBookingStatus(booking.status)) {
      continue;
    }

    const reservedSlots = bookedSlotsByDate[bookingDate] || [];
    if (!reservedSlots.includes(bookingTime)) {
      reservedSlots.push(bookingTime);
      reservedSlots.sort();
      bookedSlotsByDate[bookingDate] = reservedSlots;
    }
  }

  const blackouts = blackoutSnapshot.docs
    .map((doc) =>
      toBookingBlackoutSummary(doc.data() as Record<string, unknown> | undefined, doc.id),
    )
    .sort((left, right) => left.date.localeCompare(right.date));

  return {
    month,
    bookedSlotsByDate,
    blackouts,
  };
}

function notifyAgentsWebhook(path: string, body: Record<string, unknown>): void {
  const baseUrl = process.env.AGENTS_API_URL || "http://localhost:8080";
  const internalKey = process.env.INTERNAL_KEY || "";
  const url = `${baseUrl}${path}`;

  axios
    .post(url, body, {
      headers: {
        "Content-Type": "application/json",
        ...(internalKey ? { "X-Internal-Key": internalKey } : {}),
      },
      timeout: 5000,
    })
    .then((response) => {
      console.log(
        `>>> [AGENTS_WEBHOOK] ${path} OK (${response.status})`,
      );
    })
    .catch((error) => {
      const detail =
        (error as { response?: { status?: number; data?: unknown } })?.response
          ?.status ||
        (error instanceof Error ? error.message : String(error));
      console.warn(`>>> [AGENTS_WEBHOOK] ${path} FAIL:`, detail);
    });
}

async function startServer() {
  const firebaseConfig = readFirebaseAppletConfig();
  const firebaseAdminManager = createFirebaseAdminManager(firebaseConfig);
  await firebaseAdminManager.getState({ forceRefresh: true });
  const publicBookingConfig = createPublicBookingConfig();

  const app = express();
  app.set("trust proxy", 1);
  const PORT = Number(process.env.PORT) || 3000;
  const mode = process.env.NODE_ENV || "development";

  console.log(`>>> [SERVER] Starting FactoryFit API (${mode})`);

  const api = express.Router();
  const jsonParser = express.json({ limit: "1mb" });

  if (!process.env.TOSS_SECRET_KEY) {
    console.warn(
      ">>> [SERVER] WARNING: TOSS_SECRET_KEY is not set. 카드결제는 비활성 상태로 유지되며 무통장입금 예약에는 영향이 없습니다.",
    );
  }
  if (!process.env.VITE_TOSS_CLIENT_KEY) {
    console.warn(
      ">>> [SERVER] WARNING: VITE_TOSS_CLIENT_KEY is not set. 카드결제 UI는 비활성 상태로 유지되며 무통장입금 예약에는 영향이 없습니다.",
    );
  }
  if (!publicBookingConfig.bankTransfer.enabled) {
    console.warn(
      ">>> [SERVER] WARNING: Booking bank account config is incomplete. 고객 화면에서는 계좌 정보 대신 안내 문구가 노출됩니다.",
    );
  }

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
      success: false,
      message: "로그인 시도가 너무 많습니다. 15분 후 다시 시도해 주세요.",
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  api.get("/health", async (_req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();

    res.json({
      status: "ok",
      mode,
      time: new Date().toISOString(),
      firebaseAdmin: {
        ready: firebaseAdmin.ready,
        projectId: firebaseAdmin.projectId,
        databaseId: firebaseAdmin.databaseId,
        credentialSource: firebaseAdmin.credentialSource,
        emulatorHost: firebaseAdmin.emulatorHost,
        errorCode: firebaseAdmin.initError?.code || null,
        errorMessage: firebaseAdmin.initError?.message || null,
        hint: firebaseAdmin.initError?.hint || null,
      },
    });
  });

  api.get("/booking/public-config", async (_req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const bookingConfig = buildPublicBookingConfig(publicBookingConfig, firebaseAdmin);

    return res.json({
      success: true,
      consultationPrice: bookingConfig.consultationPrice,
      bankTransfer: bookingConfig.bankTransfer,
      backend: bookingConfig.backend,
    });
  });

  api.get("/booking/availability", async (req, res) => {
    const month = typeof req.query.month === "string" ? req.query.month.trim() : "";

    if (!isValidMonthKey(month)) {
      return sendJsonError(res, 400, {
        error: "INVALID_MONTH",
        message: "예약 가능 일정을 조회할 월 형식이 올바르지 않습니다.",
      });
    }

    const firebaseAdmin = await firebaseAdminManager.getState();
    const db = getAdminDbOrRespond(res, firebaseAdmin, "/booking/availability");
    if (!db) {
      return;
    }

    try {
      const availability = await getMonthlyBookingAvailability(db, month);
      return res.json({
        success: true,
        month: availability.month,
        reservedStatuses: Array.from(RESERVED_BOOKING_STATUSES),
        bookedSlotsByDate: availability.bookedSlotsByDate,
        blackouts: availability.blackouts,
      });
    } catch (error) {
      return sendOperationError(
        res,
        500,
        "BOOKING_AVAILABILITY_LOOKUP_FAILED",
        "예약 가능 일정을 불러오지 못했습니다.",
        error,
        {
          route: "/booking/availability",
          month,
        },
      );
    }
  });

  api.post("/admin/check-auth", jsonParser, async (req, res) => {
    const { email, uid } = req.body;
    const adminEmails = getConfiguredAdminEmails();
    const firebaseAdmin = await firebaseAdminManager.getState();

    if (email && adminEmails.includes(String(email).toLowerCase())) {
      if (uid && firebaseAdmin.ready && firebaseAdmin.db) {
        try {
          await firebaseAdmin.db.collection("users").doc(uid).set(
            {
              email: String(email).toLowerCase(),
              role: "admin",
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        } catch (dbError) {
          console.error(">>> [AUTH] Failed to update user role:", dbError);
        }
      }

      return res.json({
        isAdmin: true,
        firebaseAdminReady: firebaseAdmin.ready,
      });
    }

    return res.status(403).json({
      isAdmin: false,
      message: "관리자 권한이 없는 계정입니다.",
    });
  });

  api.get("/admin/booking-blackouts", async (req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const adminContext = getAdminContextOrRespond(req, res, firebaseAdmin, "/admin/booking-blackouts");
    if (!adminContext) {
      return;
    }

    try {
      const snapshot = await adminContext.db.collection("bookingBlackouts").orderBy("date", "asc").get();
      const blackouts = snapshot.docs.map((doc) => {
        const data = doc.data() as Record<string, unknown> | undefined;
        return {
          id: doc.id,
          date:
            typeof data?.date === "string" && data.date.trim().length > 0
              ? data.date.trim()
              : doc.id,
          reason:
            typeof data?.reason === "string" && data.reason.trim().length > 0
              ? data.reason.trim()
              : "관리자 휴무일",
          updatedByEmail:
            typeof data?.updatedByEmail === "string" && data.updatedByEmail.trim().length > 0
              ? data.updatedByEmail.trim()
              : null,
        };
      });

      console.log(">>> [BOOKING_BLACKOUTS_ADMIN] LIST_SUCCESS:", {
        email: adminContext.email,
        count: blackouts.length,
        databaseId: adminContext.databaseId,
      });

      return res.json({
        success: true,
        projectId: adminContext.projectId,
        databaseId: adminContext.databaseId,
        blackouts,
      });
    } catch (error) {
      return sendOperationError(
        res,
        500,
        "BLACKOUT_LIST_FAILED",
        "휴무일 목록을 불러오지 못했습니다.",
        error,
        {
          route: "/admin/booking-blackouts",
          email: adminContext.email,
          projectId: adminContext.projectId,
          databaseId: adminContext.databaseId,
        },
      );
    }
  });

  api.put("/admin/booking-blackouts/:date", jsonParser, async (req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const adminContext = getAdminContextOrRespond(req, res, firebaseAdmin, "/admin/booking-blackouts/:date");
    if (!adminContext) {
      return;
    }

    const date = typeof req.params.date === "string" ? req.params.date.trim() : "";
    const rawReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendJsonError(res, 400, {
        error: "INVALID_BLACKOUT_DATE",
        message: "휴무일 날짜 형식이 올바르지 않습니다.",
        context: {
          route: "/admin/booking-blackouts/:date",
          email: adminContext.email,
        },
      });
    }

    const blackoutRef = adminContext.db.collection("bookingBlackouts").doc(date);

    try {
      const existingDoc = await blackoutRef.get();
      await blackoutRef.set(
        sanitizeObject({
          date,
          reason: rawReason || "관리자 휴무일",
          updatedAt: FieldValue.serverTimestamp(),
          updatedByEmail: adminContext.email,
          createdAt: existingDoc.exists ? undefined : FieldValue.serverTimestamp(),
        }),
        { merge: true },
      );

      console.log(">>> [BOOKING_BLACKOUTS_ADMIN] SAVE_SUCCESS:", {
        email: adminContext.email,
        date,
        databaseId: adminContext.databaseId,
      });

      return res.json({
        success: true,
        projectId: adminContext.projectId,
        databaseId: adminContext.databaseId,
        blackout: {
          id: date,
          date,
          reason: rawReason || "관리자 휴무일",
          updatedByEmail: adminContext.email,
        },
      });
    } catch (error) {
      return sendOperationError(
        res,
        500,
        "BLACKOUT_SAVE_FAILED",
        "휴무일 저장에 실패했습니다.",
        error,
        {
          route: "/admin/booking-blackouts/:date",
          email: adminContext.email,
          date,
          projectId: adminContext.projectId,
          databaseId: adminContext.databaseId,
        },
      );
    }
  });

  api.delete("/admin/booking-blackouts/:date", async (req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const adminContext = getAdminContextOrRespond(req, res, firebaseAdmin, "/admin/booking-blackouts/:date");
    if (!adminContext) {
      return;
    }

    const date = typeof req.params.date === "string" ? req.params.date.trim() : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendJsonError(res, 400, {
        error: "INVALID_BLACKOUT_DATE",
        message: "휴무일 날짜 형식이 올바르지 않습니다.",
        context: {
          route: "/admin/booking-blackouts/:date",
          email: adminContext.email,
        },
      });
    }

    try {
      await adminContext.db.collection("bookingBlackouts").doc(date).delete();

      console.log(">>> [BOOKING_BLACKOUTS_ADMIN] DELETE_SUCCESS:", {
        email: adminContext.email,
        date,
        databaseId: adminContext.databaseId,
      });

      return res.json({
        success: true,
        projectId: adminContext.projectId,
        databaseId: adminContext.databaseId,
      });
    } catch (error) {
      return sendOperationError(
        res,
        500,
        "BLACKOUT_DELETE_FAILED",
        "휴무일 해제에 실패했습니다.",
        error,
        {
          route: "/admin/booking-blackouts/:date",
          email: adminContext.email,
          date,
          projectId: adminContext.projectId,
          databaseId: adminContext.databaseId,
        },
      );
    }
  });

  api.post("/admin/login", loginLimiter, jsonParser, (req, res) => {
    const { password } = req.body;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminPassword) {
      console.error(">>> [AUTH] ADMIN_PASSWORD is not set in environment variables!");
      return res.status(500).json({ error: "ADMIN_PASSWORD_NOT_SET" });
    }

    if (typeof password === "string" && password.trim() === adminPassword.trim()) {
      console.log(">>> [AUTH] Password login successful");
      return res.json({ success: true });
    }

    console.warn(">>> [AUTH] Password login failed: Incorrect password");
    return res.status(401).json({
      success: false,
      message: "비밀번호가 일치하지 않습니다.",
    });
  });

  api.get("/exchange-rate", async (_req, res) => {
    try {
      const response = await axios.get("https://open.er-api.com/v6/latest/CNY", {
        timeout: 5000,
      });
      const krwRate = response.data?.rates?.KRW;

      if (krwRate) {
        return res.json({ rate: parseFloat((krwRate * 1.015).toFixed(2)) });
      }

      return res.status(500).json({ error: "RATE_NOT_FOUND" });
    } catch {
      return res.status(503).json({ rate: 215.5, fallback: true });
    }
  });

  api.post("/application/notify", jsonParser, async (req, res) => {
    console.log(">>> [APPLICATION_NOTIFY] Received request:", {
      applicationId: req.body.applicationId,
      status: req.body.status,
    });

    try {
      const {
        applicationId,
        formData,
        totalScore,
        status,
        firestoreId,
        referenceFileName,
        referenceFileUrl,
      } = req.body;

      if (!formData || !formData.company) {
        return res.status(400).json({
          error: "MISSING_FORM_DATA",
          message: "회사명을 포함한 신청서 정보가 필요합니다.",
        });
      }

      const notificationResult = await sendMailBestEffort(
        "APPLICATION_ADMIN",
        createApplicationAdminMailMessage({
          applicationId,
          firestoreId: getOptionalString(firestoreId) || undefined,
          totalScore: Number.isFinite(Number(totalScore)) ? Number(totalScore) : undefined,
          status: getOptionalString(status) || undefined,
          formData: {
            ...formData,
            referenceFileName,
            referenceFileUrl,
          },
        }),
      );

      if (!notificationResult.delivered) {
        return res.json({ success: true, warning: notificationResult.warning });
      }

      return res.json({ success: true });
    } catch (error) {
      console.error(">>> [APPLICATION_NOTIFY] Internal error:", error);
      return res.status(500).json({
        error: "NOTIFY_FAILED",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  api.post("/booking/create", jsonParser, async (req, res) => {
    console.log(">>> [BOOKING_CREATE] REQUEST:", {
      applicationId: req.body.applicationId,
      date: req.body.date,
      time: req.body.time,
    });

    const firebaseAdmin = await firebaseAdminManager.getState();
    const db = getAdminDbOrRespond(res, firebaseAdmin, "/booking/create");
    if (!db) {
      return;
    }

    try {
      const { applicationId, date, time, amount, userEmail, userUid } = req.body;

      if (!applicationId || typeof applicationId !== "string" || applicationId.length < 5) {
        return sendJsonError(res, 400, {
          error: "INVALID_APPLICATION_ID",
          message: "신청서 ID가 올바르지 않습니다.",
        });
      }
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
        return sendJsonError(res, 400, {
          error: "INVALID_DATE_FORMAT",
          message: "예약 날짜 형식이 올바르지 않습니다.",
        });
      }
      if (!time || !/^\d{2}:\d{2}$/.test(String(time))) {
        return sendJsonError(res, 400, {
          error: "INVALID_TIME_FORMAT",
          message: "예약 시간 형식이 올바르지 않습니다.",
        });
      }

      const expectedPrice = Number(process.env.VITE_CONSULTATION_PRICE) || 70000;
      if (Number(amount) != expectedPrice) {
        return sendJsonError(res, 400, {
          error: "INVALID_AMOUNT",
          message: "결제 금액이 올바르지 않습니다.",
          details: `expected=${expectedPrice}`,
        });
      }

      let applicationRecord;
      try {
        applicationRecord = await findApplicationById(db, applicationId);
      } catch (lookupError) {
        return sendOperationError(
          res,
          500,
          "APPLICATION_LOOKUP_FAILED",
          "신청 정보 조회 중 오류가 발생했습니다.",
          lookupError,
          { route: "/booking/create" },
        );
      }

      if (!applicationRecord) {
        return sendJsonError(res, 404, {
          error: "APPLICATION_NOT_FOUND",
          message: "신청 정보를 찾을 수 없습니다.",
        });
      }

      const applicationContact = extractNotificationContactContext(applicationRecord.data);

      let blackout;
      try {
        blackout = await findBookingBlackout(db, String(date));
      } catch (blackoutLookupError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_BLACKOUT_LOOKUP_FAILED",
          "휴무일 조회 중 오류가 발생했습니다.",
          blackoutLookupError,
          { route: "/booking/create", date: String(date) },
        );
      }

      if (blackout) {
        return sendJsonError(res, 409, {
          error: "BOOKING_BLACKOUT",
          message: `선택하신 날짜는 예약이 불가능한 일정입니다. ${blackout.reason}`,
          details: blackout.reason,
        });
      }

      let conflictSnapshot;
      try {
        conflictSnapshot = await db.collection("bookings").where("date", "==", date).where("time", "==", time).get();
      } catch (queryError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_CONFLICT_CHECK_FAILED",
          "예약 중복 확인 중 오류가 발생했습니다.",
          queryError,
          { route: "/booking/create" },
        );
      }

      const conflicts = conflictSnapshot.docs.filter((doc) => isReservedBookingStatus(doc.data().status));
      if (conflicts.length > 0) {
        return sendJsonError(res, 409, {
          error: "BOOKING_CONFLICT",
          message: "이미 예약된 시간입니다. 다른 시간을 선택해 주세요.",
        });
      }

      const orderId = `BK-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      const bookingData = sanitizeObject({
        applicationId,
        date,
        time,
        amount: Number(amount),
        orderId,
        status: "pending",
        userEmail: userEmail || "anonymous",
        userUid: userUid || "anonymous",
        customerName: applicationContact.customerName,
        customerEmail: applicationContact.customerEmail,
        customerContact: applicationContact.customerContact,
        customerCompany: applicationContact.companyName,
        productName: applicationContact.productName,
        description: applicationContact.description,
        referenceUrl: applicationContact.referenceUrl,
        referenceFileName: applicationContact.referenceFileName,
        referenceFileUrl: applicationContact.referenceFileUrl,
        createdAt: FieldValue.serverTimestamp(),
      });

      try {
        const docRef = await db.collection("bookings").add(bookingData);
        return res.json({ success: true, orderId, bookingId: docRef.id });
      } catch (saveError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_SAVE_FAILED",
          "예약 정보 저장에 실패했습니다.",
          saveError,
          { route: "/booking/create" },
        );
      }
    } catch (error) {
      console.error(">>> [BOOKING_CREATE] FINAL_ERROR:", error);
      return sendJsonError(res, 500, {
        error: "BOOKING_CREATE_FAILED",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  api.post("/booking/bank-transfer", jsonParser, async (req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const db = getAdminDbOrRespond(res, firebaseAdmin, "/booking/bank-transfer");
    if (!db) {
      return;
    }

    try {
      const { applicationId, date, time, amount, userEmail, userUid, invoiceType, invoiceData } = req.body;

      console.log(">>> [BANK_API] REQUEST:", {
        applicationId,
        date,
        time,
        invoiceType: invoiceType || "none",
      });

      if (!applicationId || typeof applicationId !== "string" || applicationId.length < 5) {
        return sendJsonError(res, 400, {
          error: "INVALID_APP_ID",
          message: "신청서 ID가 올바르지 않습니다.",
        });
      }
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
        return sendJsonError(res, 400, {
          error: "INVALID_DATE_FORMAT",
          message: "예약 날짜 형식이 올바르지 않습니다.",
        });
      }
      if (!time || !/^\d{2}:\d{2}$/.test(String(time))) {
        return sendJsonError(res, 400, {
          error: "INVALID_TIME_FORMAT",
          message: "예약 시간 형식이 올바르지 않습니다.",
        });
      }
      if (!["none", "cash", "tax"].includes(String(invoiceType || "none"))) {
        return sendJsonError(res, 400, {
          error: "INVALID_INVOICE_TYPE",
          message: "증빙 서류 유형이 올바르지 않습니다.",
        });
      }

      if (invoiceType === "cash" && !invoiceData?.phone) {
        return sendJsonError(res, 400, {
          error: "INVALID_INVOICE_DATA",
          message: "현금영수증 발행을 위한 휴대폰 번호가 필요합니다.",
        });
      }
      if (invoiceType === "tax" && (!invoiceData?.bizNumber || !invoiceData?.bizName || !invoiceData?.email)) {
        return sendJsonError(res, 400, {
          error: "INVALID_INVOICE_DATA",
          message: "세금계산서 발행을 위한 사업자번호, 상호명, 이메일이 필요합니다.",
        });
      }

      const expectedPrice = Number(process.env.VITE_CONSULTATION_PRICE) || 70000;
      if (Number(amount) != expectedPrice) {
        return sendJsonError(res, 400, {
          error: "INVALID_AMOUNT",
          message: "결제 금액이 올바르지 않습니다.",
          details: `expected=${expectedPrice}`,
        });
      }

      let applicationRecord;
      try {
        applicationRecord = await findApplicationById(db, applicationId);
        console.log(">>> [BANK_API] APPLICATION_LOOKUP_FOUND:", Boolean(applicationRecord));
      } catch (lookupError) {
        return sendOperationError(
          res,
          500,
          "APPLICATION_LOOKUP_FAILED",
          "신청 정보 조회 중 오류가 발생했습니다.",
          lookupError,
          {
            route: "/booking/bank-transfer",
            projectId: firebaseAdmin.projectId,
            databaseId: firebaseAdmin.databaseId,
          },
        );
      }

      if (!applicationRecord) {
        return sendJsonError(res, 404, {
          error: "APPLICATION_NOT_FOUND",
          message: "신청 정보를 찾을 수 없습니다. 신청 번호를 다시 확인해 주세요.",
        });
      }

      const applicationContact = extractNotificationContactContext(applicationRecord.data);

      let blackout;
      try {
        blackout = await findBookingBlackout(db, String(date));
      } catch (blackoutLookupError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_BLACKOUT_LOOKUP_FAILED",
          "휴무일 조회 중 오류가 발생했습니다.",
          blackoutLookupError,
          {
            route: "/booking/bank-transfer",
            date: String(date),
            projectId: firebaseAdmin.projectId,
            databaseId: firebaseAdmin.databaseId,
          },
        );
      }

      if (blackout) {
        return sendJsonError(res, 409, {
          error: "BOOKING_BLACKOUT",
          message: `선택하신 날짜는 예약이 불가능한 일정입니다. ${blackout.reason}`,
          details: blackout.reason,
        });
      }

      let conflictSnapshot;
      try {
        conflictSnapshot = await db.collection("bookings").where("date", "==", date).where("time", "==", time).get();
      } catch (queryError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_CONFLICT_CHECK_FAILED",
          "예약 중복 확인 중 오류가 발생했습니다.",
          queryError,
          {
            route: "/booking/bank-transfer",
            projectId: firebaseAdmin.projectId,
            databaseId: firebaseAdmin.databaseId,
          },
        );
      }

      const conflicts = conflictSnapshot.docs.filter((doc) => isReservedBookingStatus(doc.data().status));
      console.log(">>> [BANK_API] CONFLICT_CHECK_RESULT:", conflicts.length);

      if (conflicts.length > 0) {
        return sendJsonError(res, 409, {
          error: "BOOKING_CONFLICT",
          message: "이미 예약된 시간입니다. 다른 시간을 선택해 주세요.",
        });
      }

      const orderId = `BT-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      const bookingData = sanitizeObject({
        applicationId,
        date,
        time,
        amount: Number(amount),
        orderId,
        status: "bank_transfer_pending",
        paymentMethod: "BANK_TRANSFER",
        userEmail: userEmail || "anonymous",
        userUid: userUid || "anonymous",
        invoiceType: invoiceType || "none",
        invoiceData: invoiceData || null,
        customerName: applicationContact.customerName,
        customerEmail: applicationContact.customerEmail,
        customerContact: applicationContact.customerContact,
        customerCompany: applicationContact.companyName,
        productName: applicationContact.productName,
        description: applicationContact.description,
        referenceUrl: applicationContact.referenceUrl,
        referenceFileName: applicationContact.referenceFileName,
        referenceFileUrl: applicationContact.referenceFileUrl,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      let docRef;
      try {
        docRef = await db.collection("bookings").add(bookingData);
        console.log(">>> [BANK_API] BOOKING_SAVE_DOC_ID:", docRef.id);
      } catch (saveError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_SAVE_FAILED",
          "무통장 입금 예약 정보 저장에 실패했습니다.",
          saveError,
          {
            route: "/booking/bank-transfer",
            projectId: firebaseAdmin.projectId,
            databaseId: firebaseAdmin.databaseId,
          },
        );
      }

      const notificationTasks: Array<Promise<NotificationDispatchResult>> = [
        sendMailBestEffort(
          "BANK_TRANSFER_ADMIN",
          createBankTransferAdminMailMessage({
            applicationId,
            bookingId: docRef.id,
            orderId,
            date: String(date),
            time: String(time),
            amount: Number(amount),
            invoiceType,
            invoiceData,
            contact: applicationContact,
          }),
        ),
      ];

      if (applicationContact.customerEmail) {
        notificationTasks.push(
          sendMailBestEffort(
            "BANK_TRANSFER_CUSTOMER",
            createBankTransferCustomerMailMessage({
              to: applicationContact.customerEmail,
              customerName: applicationContact.customerName,
              date: String(date),
              time: String(time),
              amount: Number(amount),
              orderId,
              productName: applicationContact.productName,
              bankTransfer: publicBookingConfig.bankTransfer,
            }),
          ),
        );
      } else {
        console.warn(">>> [BANK_TRANSFER_CUSTOMER_MAIL_SKIP] Missing customer email.");
      }

      void Promise.allSettled(notificationTasks);

      notifyAgentsWebhook("/webhooks/booking-status-change", {
        bookingId: docRef.id,
        status: "bank_transfer_pending",
        payload: {
          name: applicationContact.customerName || null,
          bookingAt: `${date} ${time}`,
          amount: Number(amount),
        },
      });

      return res.json({ success: true, orderId, bookingId: docRef.id });
    } catch (error) {
      console.error(">>> [BANK_API] FINAL_ERROR:", error);
      return sendJsonError(res, 500, {
        error: "BANK_TRANSFER_FAILED",
        message: "무통장 입금 예약 중 알 수 없는 오류가 발생했습니다.",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  api.post("/payment/confirm", jsonParser, async (req, res) => {
    const firebaseAdmin = await firebaseAdminManager.getState();
    const db = getAdminDbOrRespond(res, firebaseAdmin, "/payment/confirm");
    if (!db) {
      return;
    }

    const { paymentKey, orderId, amount } = req.body;
    console.log(">>> [PAYMENT_CONFIRM] REQUEST:", { orderId, amount });

    const secretKey = process.env.TOSS_SECRET_KEY;

    if (!secretKey) {
      return sendJsonError(res, 500, {
        error: "MISSING_SECRET_KEY",
        message: "결제 서버 설정이 완료되지 않았습니다.",
      });
    }

    const basicToken = Buffer.from(`${secretKey}:`).toString("base64");

    try {
      const response = await axios.post(
        "https://api.tosspayments.com/v1/payments/confirm",
        { paymentKey, orderId, amount },
        {
          headers: {
            Authorization: `Basic ${basicToken}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        },
      );

      let querySnapshot;
      try {
        querySnapshot = await db.collection("bookings").where("orderId", "==", orderId).limit(1).get();
      } catch (lookupError) {
        return sendOperationError(
          res,
          500,
          "BOOKING_LOOKUP_FAILED",
          "결제와 연결된 예약 정보를 조회하지 못했습니다.",
          lookupError,
          { route: "/payment/confirm" },
        );
      }

      if (!querySnapshot.empty) {
        const bookingDoc = querySnapshot.docs[0];
        const bookingData = bookingDoc.data();
        const customerEmail = getOptionalString(bookingData.customerEmail);
        const customerName = getOptionalString(bookingData.customerName) || "고객님";
        const productName = getOptionalString(bookingData.productName) || "상담 서비스";
        const date = getOptionalString(bookingData.date) || "미정";
        const time = getOptionalString(bookingData.time) || "미정";

        try {
          await bookingDoc.ref.update({
            paymentKey,
            status: "confirmed",
            confirmedAt: FieldValue.serverTimestamp(),
            paymentMethod: response.data.method,
            paymentDetail: response.data.card || response.data.easyPay || null,
          });
        } catch (updateError) {
          return sendOperationError(
            res,
            500,
            "BOOKING_UPDATE_FAILED",
            "결제 완료 후 예약 상태를 업데이트하지 못했습니다.",
            updateError,
            { route: "/payment/confirm" },
          );
        }

        notifyAgentsWebhook("/webhooks/booking-status-change", {
          bookingId: bookingDoc.id,
          status: "confirmed",
          payload: {
            name: customerName,
            bookingAt: `${date} ${time}`,
            amount: Number(amount),
          },
        });

        notifyAgentsWebhook("/webhooks/payment-completed", {
          bookingId: bookingDoc.id,
          payload: {
            name: customerName,
            amount: Number(amount),
            paymentKey,
          },
        });

        const notificationTasks: Array<Promise<NotificationDispatchResult>> = [
          sendMailBestEffort(
            "PAYMENT_CONFIRM_ADMIN",
            createPaymentConfirmAdminMailMessage({
              applicationId: getOptionalString(bookingData.applicationId) || "알 수 없음",
              bookingId: bookingDoc.id,
              orderId,
              date,
              time,
              amount: Number(amount),
              paymentMethod: response.data.method,
              contact: {
                customerName,
                customerEmail: customerEmail || "알 수 없음",
                customerContact: getOptionalString(bookingData.customerContact) || "알 수 없음",
                companyName: getOptionalString(bookingData.customerCompany) || "알 수 없음",
                productName,
                description: getOptionalString(bookingData.description) || "없음",
                referenceUrl: getOptionalString(bookingData.referenceUrl) || "없음",
                referenceFileName: getOptionalString(bookingData.referenceFileName) || "없음",
                referenceFileUrl: getOptionalString(bookingData.referenceFileUrl) || "없음",
              },
            }),
          ),
        ];

        if (customerEmail) {
          notificationTasks.push(
            sendMailBestEffort(
              "PAYMENT_CONFIRM_CUSTOMER",
              createPaymentConfirmCustomerMailMessage({
                to: customerEmail,
                customerName,
                date,
                time,
                amount: Number(amount),
                orderId,
                productName,
              }),
            ),
          );
        } else {
          console.warn(">>> [PAYMENT_CONFIRM_CUSTOMER_MAIL_SKIP] Missing customer email.");
        }

        void Promise.allSettled(notificationTasks);
      } else {
        console.error(">>> [PAYMENT_CONFIRM] Booking not found for orderId:", orderId);
      }

      return res.json(response.data);
    } catch (error) {
      console.error(">>> [PAYMENT_CONFIRM] Error:", error);
      const errorResponse = (error as { response?: { status?: number; data?: unknown } })?.response;

      if (errorResponse?.data && typeof errorResponse.data === "object" && errorResponse.data !== null) {
        return res.status(errorResponse.status || 500).json({
          success: false,
          ...(errorResponse.data as Record<string, unknown>),
        });
      }

      return sendJsonError(res, errorResponse?.status || 500, {
        error: "CONFIRM_FAILED",
        message: "결제 승인 확인 중 오류가 발생했습니다.",
      });
    }
  });

  app.use("/api", api);

  if (mode !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log(">>> [SERVER] Starting in production mode...");
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));

    // Add X-Robots-Tag for specific routes
    app.use((req, res, next) => {
      const noindexRoutes = ["/admin", "/login", "/dashboard", "/complete", "/payment/success", "/payment/fail"];
      if (noindexRoutes.some((route) => req.path.startsWith(route))) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      }
      next();
    });

    app.get("*", (req, res) => {
      const indexPath = path.resolve(distPath, "index.html");
      res.sendFile(indexPath);
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("[SERVER ERROR]", err);
    if (res.headersSent) {
      return next(err);
    }
    if (req.url.startsWith("/api")) {
      return res.status(500).json({
        error: "INTERNAL_SERVER_ERROR",
        message: err instanceof Error ? err.message : String(err),
      });
    }
    return res.status(500).send("Internal Server Error");
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`>>> [SERVER] Listening on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error(">>> [SERVER] Fatal startup error:", error);
});
