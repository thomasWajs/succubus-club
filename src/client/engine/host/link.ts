/**
 * The WebSocket to a game on the server : the seat joined on it, joined again when the connection
 * drops, the last command sent again when the server may have lost it. It deals with bytes only :
 * what the messages mean is the host's.
 */

import type { Out } from '@/client/engine/api.ts'
import { EngineGone, EngineUnreachable } from '@/client/engine/host/errors.ts'
import { ENGINE_SERVER } from '@/client/engine/host/server.ts'

// How long to wait before sending again a command refused as too many in a second
const RATE_LIMITED_RETRY = 1000

// The waits before each try to join again a game whose connection dropped ( a sleep, a network
// change ) : the game fails after the last, a minute on ( the server keeps the seat longer )
const REJOIN_DELAYS = [500, 1000, 2000, 4000, 8000, 15000, 30000]

// Whether the server answers that the game is not there any more ( false while it is out of reach )
export async function gameGone(game: string): Promise<boolean> {
    try {
        const res = await fetch(`${ENGINE_SERVER}/games/${game}/ws`)
        return res.status == 404
    } catch {
        return false
    }
}

export async function openSocket(game: string): Promise<WebSocket> {
    const ws = new WebSocket(`${ENGINE_SERVER.replace(/^http/, 'ws')}/games/${game}/ws`)
    await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve()
        ws.onerror = () => reject(new EngineUnreachable())
    })
    return ws
}

export type LinkListener = {
    // A message of the server's, but the errors the link deals with itself
    message(m: Out): void
    // The link gave up : the game is gone, or out of reach
    failed(error: Error): void
    // Told when the connection drops ( true ) and when the game is joined again ( false )
    connection(lost: boolean): void
}

export type LinkOptions = {
    // Joined again from a refreshed page, not yet seated : the failure is told at once when the
    // connection drops, no table to wait on ( a new game's first join is retried as any other )
    resuming?: boolean
    // The game told again from its first message, to rebuild the table and its log : the `join` is
    // sent after 0, and the server answers with a `replay` ( up to which message the game is told
    // again ), then every message from the first. A server that no longer holds the first ( too many
    // messages, a restart ) answers from the table as it stands, with no `replay`. See replayAsked
    fromStart?: boolean
}

export class EngineLink {
    // The last message's number : a game joined again resumes after it
    private seq = 0
    // The last command sent : sent again when the server refuses it as too many, or after joining
    // again while the server has not answered it ( the dropped connection may have lost it )
    private sent: string | null = null
    // The seat taken on a connection
    private seated = false
    private fromStart: boolean
    private readonly resuming: boolean
    // The game ended or left : nothing to join again, nothing to leave
    private done = false
    // A failure : never joined again, the game left as it is
    private stopped = false
    // The last command sent again after joining again : refused as stale when the server had it
    resent = false

    // The seat joined on the socket
    constructor(
        private game: string,
        private token: string,
        private ws: WebSocket,
        private listener: LinkListener,
        options: LinkOptions = {},
    ) {
        this.resuming = options.resuming ?? false
        this.fromStart = options.fromStart ?? false
        this.join(ws)
    }

    // Whether the game told again from its first message is asked, and the server's first message has
    // not told yet if a replay comes
    get replayAsked(): boolean {
        return this.fromStart
    }

    // The seat taken on this connection : from the start, or after the last message received
    private join(ws: WebSocket) {
        this.ws = ws
        ws.onmessage = e => this.receive(JSON.parse(e.data) as Out)
        ws.onclose = () => void this.rejoin()
        // After the last message received ( 0 while a replay is asked and not started )
        const after =
            this.fromStart ? { after: 0 }
            : this.seq > 0 ? { after: this.seq }
            : {}
        ws.send(JSON.stringify({ type: 'join', token: this.token, ...after }))
    }

    private receive(m: Out) {
        if (m.seq > 0) {
            this.seq = m.seq
            this.sent = null
        }
        switch (m.type) {
            case 'replay':
                this.fromStart = false
                break
            case 'joined':
                this.fromStart = false
                this.seated = true
                break
            case 'error':
                if (m.error == 'rate_limited') {
                    this.retry()
                    return
                }
                // The command sent again after joining again, which the server had taken already
                if (this.resent && m.error == 'stale') {
                    this.resent = false
                    return
                }
                break
        }
        this.listener.message(m)
    }

    // The last command sent, again a second later unless the server answered it meanwhile
    private retry() {
        const sent = this.sent
        setTimeout(() => {
            if (sent && this.sent == sent && this.ws.readyState == WebSocket.OPEN) {
                this.ws.send(sent)
            }
        }, RATE_LIMITED_RETRY)
    }

    send(command: object) {
        this.resent = false
        this.sent = JSON.stringify(command)
        if (this.ws.readyState == WebSocket.OPEN) {
            this.ws.send(this.sent)
        }
    }

    // A dropped connection : the game joined again, the server sending again what followed the last
    // message received, and the last command sent again ( see resent )
    private async rejoin() {
        if (this.done || this.stopped) {
            return
        }
        if (this.resuming && !this.seated) {
            this.listener.failed(new EngineUnreachable())
            return
        }
        this.listener.connection(true)
        for (const delay of REJOIN_DELAYS) {
            await new Promise(resolve => setTimeout(resolve, delay))
            // The game left meanwhile
            if (this.done) {
                return
            }
            let ws: WebSocket
            try {
                ws = await openSocket(this.game)
            } catch {
                // The game gone ( the server restarted ) : no use trying again
                if (await gameGone(this.game)) {
                    this.listener.failed(new EngineGone())
                    return
                }
                continue
            }
            if (this.done) {
                ws.close()
                return
            }
            this.join(ws)
            if (this.sent) {
                this.resent = true
                ws.send(this.sent)
            }
            this.listener.connection(false)
            return
        }
        this.listener.failed(new EngineUnreachable())
    }

    // A failure : the connection is never joined again, left open for the server to close
    stop() {
        this.stopped = true
    }

    // The game ended or given up : the connection closed, never joined again
    close() {
        this.done = true
        this.ws.close()
    }

    // The game left ( another started, the table reset ) : told to the server, which ends it, or it
    // would count as live until its idle timeout and hold a deploy. A socket down leaves it to the
    // timeout
    leave() {
        if (!this.done && this.ws.readyState == WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'leave' }))
        }
        this.close()
    }
}
