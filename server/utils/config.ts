import { existsSync } from 'node:fs';
import path from 'node:path';
import { type ZodType, z } from 'zod';

type NoUndefined<T> = T extends undefined ? never : T;

const envFile = path.join(import.meta.dirname, '../../.env');
if (!process.env.API_PORT && existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
const isProduction = process.env.NODE_ENV === 'production';
const MailProvider = z.enum(['fake', 'brevo', 'nodemailer']);
export type MailProvider = z.infer<typeof MailProvider>;

const devDefaultValue = <T extends ZodType>(
  t: T,
  defaultValue: NoUndefined<z.infer<T>>
) => {
  if (!isProduction) {
    return t.default(defaultValue);
  }

  return t;
};

const coerceBoolean = () =>
  z.enum(['true', 'false']).transform((b) => b === 'true');

const logLevelValidator = z.enum(['DEBUG', 'INFO', 'WARNING', 'ERROR']);
export type LogLevel = z.infer<typeof logLevelValidator>;
const configValidator = z
  .object({
    APPLICATION_HOST: z.url().default('http://localhost:3000'),
    CHECK_LABORATORY_EMAILS_ENABLED: coerceBoolean().default(false),
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    API_PORT: z.coerce.number().default(3001),
    AUTH_SECRET: z.string(),
    AUTH_EXPIRES_IN: z.string().default('12 hours'),
    AUTH_CLIENT_ID: z.string().nullish(),
    AUTH_CLIENT_SECRET: z.string().nullish(),
    AUTH_PROVIDER_URL: z.url().nullish(),
    AUTH_TOKEN_ALGORITHM: z.string().default('RS256'),
    AUTH_USER_INFO_ALGORITHM: z.string().nullish(),
    DATABASE_URL: z.string(),
    DATABASE_KYSELY_POOL_MAX: z.coerce.number().default(30),
    DATABASE_KNEX_POOL_MAX: z.coerce.number().default(10),
    LOG_LEVEL: logLevelValidator.default('INFO'),
    MAIL_FROM: z.email().default('contact@maestro.beta.gouv.fr'),
    MAIL_SUPPORT: z.email().default('contact@maestro.beta.gouv.fr'),
    MAILER_PROVIDER: MailProvider.default('fake'),
    MAILER_HOST: z.string().nullish(),
    MAILER_PORT: z.coerce.number().nullish(),
    MAILER_USER: z.string().nullish(),
    MAILER_PASSWORD: z.string().nullish(),
    MAILER_API_KEY: z.string().nullish(),
    MAILER_EVENT_API_KEY: devDefaultValue(z.string(), 'eventApiKey'),
    MAILER_SECURE: coerceBoolean().default(false),
    MAX_RATE: z.coerce.number().default(10000),
    S3_ENDPOINT: devDefaultValue(z.url(), 'http://localhost:9090'),
    S3_REGION: devDefaultValue(z.string(), 'whatever'),
    S3_ACCESS_KEY_ID: devDefaultValue(z.string(), 'key'),
    S3_SECRET_ACCESS_KEY: devDefaultValue(z.string(), 'secret'),
    S3_BUCKET: z.string().default('maestro'),
    SENTRY_DSN: z.string().nullish(),
    SENTRY_ENABLED: coerceBoolean().default(isProduction),
    ADDRESS_API_URL: z.url().default('https://api-adresse.data.gouv.fr'),
    COMPANY_API_URL: z
      .url()
      .default('https://recherche-entreprises.api.gouv.fr'),
    INBOX_MAILBOX_NAME: z.string().default('Inbox'),
    INBOX_SUCCESSBOX_NAME: z.string().default('Trash'),
    INBOX_ERRORBOX_NAME: z.string().default('Trash'),
    INBOX_HOST: z.string().nullish(),
    INBOX_USER: z.string().nullish(),
    INBOX_PASSWORD: z.string().nullish(),
    INBOX_PORT: z.coerce.number().default(993),
    M2M_BASIC_TOKEN: devDefaultValue(z.string(), 'basicToken'),
    SEVES_BASIC_TOKEN: devDefaultValue(z.string(), 'basicTokenSeves'),
    TCHAP_HOMESERVER_URL: z.url().nullish(),
    TCHAP_ACCESS_TOKEN: z.string().nullish(),
    TCHAP_ROOM_ID: z.string().nullish(),
    BROWSERLESS_URL: devDefaultValue(
      z.string(),
      'ws://localhost:3002?token=1234512345'
    ),
    SIGAL_EMAIL: devDefaultValue(z.email(), 'contact@maestro.beta.gouv.fr'),
    SIGAL_EMAIL_DDSV_PREFIX: devDefaultValue(
      z.email(),
      'contact-ddsv@maestro.beta.gouv.fr'
    ),
    SIGAL_SFTP_HOST: z.string().nullish(),
    SIGAL_SFTP_PASSPHRASE: z.string().nullish(),
    SIGAL_SFTP_PRIVATE_KEY: z.string().nullish(),
    SIGAL_SFTP_USERNAME: z.string().nullish()
  })
  .transform((c) => {
    return {
      application: {
        host: c.APPLICATION_HOST,
        checkLaboratoryEmailsEnabled: c.CHECK_LABORATORY_EMAILS_ENABLED,
        logLevel: c.LOG_LEVEL
      },
      environment: c.NODE_ENV,
      serverPort: c.API_PORT,
      auth: {
        secret: c.AUTH_SECRET,
        expiresIn: c.AUTH_EXPIRES_IN,
        clientId: c.AUTH_CLIENT_ID,
        clientSecret: c.AUTH_CLIENT_SECRET,
        providerUrl: c.AUTH_PROVIDER_URL,
        tokenAlgorithm: c.AUTH_TOKEN_ALGORITHM,
        userInfoAlgorithm: c.AUTH_USER_INFO_ALGORITHM
      },
      databaseUrl: c.DATABASE_URL,
      databasePool: {
        kyselyMax: c.DATABASE_KYSELY_POOL_MAX,
        knexMax: c.DATABASE_KNEX_POOL_MAX
      },
      mail: {
        from: c.MAIL_FROM,
        support: c.MAIL_SUPPORT
      },
      mailer: {
        provider: c.MAILER_PROVIDER,
        host: c.MAILER_HOST,
        port: c.MAILER_PORT,
        user: c.MAILER_USER,
        password: c.MAILER_PASSWORD,
        apiKey: c.MAILER_API_KEY,
        eventApiKey: c.MAILER_EVENT_API_KEY,
        secure: c.MAILER_SECURE
      },
      maxRate: c.MAX_RATE,
      s3: {
        client: {
          endpoint: c.S3_ENDPOINT,
          region: c.S3_REGION,
          credentials: {
            accessKeyId: c.S3_ACCESS_KEY_ID,
            secretAccessKey: c.S3_SECRET_ACCESS_KEY
          }
        },
        bucket: c.S3_BUCKET
      },
      sentry: {
        dsn: c.SENTRY_DSN,
        enabled: c.SENTRY_ENABLED
      },
      apis: {
        address: {
          url: c.ADDRESS_API_URL
        },
        company: {
          url: c.COMPANY_API_URL
        }
      },
      inbox: {
        mailboxName: c.INBOX_MAILBOX_NAME,
        successboxName: c.INBOX_SUCCESSBOX_NAME,
        errorboxName: c.INBOX_ERRORBOX_NAME,
        host: c.INBOX_HOST,
        user: c.INBOX_USER,
        password: c.INBOX_PASSWORD,
        port: c.INBOX_PORT
      },
      browserlessUrl: c.BROWSERLESS_URL,
      tchap: {
        homeserverUrl: c.TCHAP_HOMESERVER_URL,
        accessToken: c.TCHAP_ACCESS_TOKEN,
        roomId: c.TCHAP_ROOM_ID
      },
      m2mBasicToken: c.M2M_BASIC_TOKEN,
      sevesBasicToken: c.SEVES_BASIC_TOKEN,
      sigal: {
        email: c.SIGAL_EMAIL,
        emailDdsvPrefix: c.SIGAL_EMAIL_DDSV_PREFIX,
        sftp: {
          privateKey: c.SIGAL_SFTP_PRIVATE_KEY,
          passphrase: c.SIGAL_SFTP_PASSPHRASE,
          host: c.SIGAL_SFTP_HOST,
          username: c.SIGAL_SFTP_USERNAME
        }
      }
    };
  });

const config = configValidator.parse(process.env);

export default config;
