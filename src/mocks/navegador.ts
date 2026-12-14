import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'
import { handlersPanel } from './panel'

export const worker = setupWorker(...handlers, ...handlersPanel)
