import { createMobileCrashReporting } from './mobileCrashReporting'
import { mobileRuntimeContext, mobileTelemetryConfig } from './mobileTelemetryRuntime'
import { createMobileSentryDriver } from './mobileSentryDriver'
import { isMobileSentryDsn } from './mobileSentryDsn'
import { registerMobileCrashReporter } from './mobileCrashChannel'
import { combineMobileCrashDrivers } from './mobileCombinedCrashDriver'
import { mobileNativeCrash } from './mobileNativeCrash'

const dsn = mobileTelemetryConfig().sentryDsn
const metadata = mobileRuntimeContext()
const javascript = createMobileSentryDriver({ metadata, dsn }, () => import('@sentry/react-native'))
const driver = combineMobileCrashDrivers(javascript, mobileNativeCrash(dsn, metadata))
export const mobileCrashReporting = createMobileCrashReporting({ configured: isMobileSentryDsn(dsn), driver })
registerMobileCrashReporter(mobileCrashReporting.capture)
