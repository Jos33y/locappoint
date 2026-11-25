// Every email LocAppoint sends, by queue kind. Add a kind here and a sample in tests/suites/emails.mjs.

import { ACCOUNT } from './account.ts'
import { BOOKING } from './booking.ts'
import { STATEMENT } from './statement.ts'
import { RECEIPT } from './receipt.ts'
import { TRIP } from './trip.ts'
import { SUPPORT } from './support.ts'
import { BLOCKS } from './blocks.ts'
import { RELIABILITY } from './reliability.ts'
import { VERIFICATION } from './verification.ts'
import { CALL } from './call.ts'
import { CHAT } from './chat.ts'
import type { Render } from '../types.ts'

export const RENDER: Record<string, Render> = { ...ACCOUNT, ...BOOKING, ...STATEMENT, ...RECEIPT, ...TRIP, ...SUPPORT, ...BLOCKS, ...RELIABILITY, ...VERIFICATION, ...CALL, ...CHAT }
