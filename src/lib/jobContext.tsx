import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type JobKind = 'analyze' | 'classify' | 'jury' | 'chat' | 'save'

export type AppJob = {
  id: string
  kind: JobKind
  label: string
  status: 'running' | 'done' | 'error'
  startedAt: string
  finishedAt?: string
  message?: string
  /** 完成后建议去报告页看 */
  goReport?: boolean
}

type JobContextValue = {
  jobs: AppJob[]
  running: AppJob[]
  isKindRunning: (kind: JobKind) => boolean
  anyAgentRunning: boolean
  startJob: <T>(opts: {
    kind: JobKind
    label: string
    goReport?: boolean
    run: () => Promise<T>
  }) => Promise<T>
  dismissJob: (id: string) => void
  clearFinished: () => void
}

const Ctx = createContext<JobContextValue | null>(null)

let seq = 0

export function JobProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<AppJob[]>([])

  const dismissJob = useCallback((id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id))
  }, [])

  const clearFinished = useCallback(() => {
    setJobs((prev) => prev.filter((j) => j.status === 'running'))
  }, [])

  const startJob = useCallback(
    async <T,>(opts: {
      kind: JobKind
      label: string
      goReport?: boolean
      run: () => Promise<T>
    }) => {
      const id = `job-${Date.now()}-${++seq}`
      const startedAt = new Date().toISOString()
      setJobs((prev) => [
        {
          id,
          kind: opts.kind,
          label: opts.label,
          status: 'running',
          startedAt,
          goReport: opts.goReport,
        },
        ...prev,
      ])
      try {
        const result = await opts.run()
        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'done' as const,
                  finishedAt: new Date().toISOString(),
                  message: opts.goReport
                    ? '已完成，可在报告页查看产物'
                    : '已完成',
                }
              : j,
          ),
        )
        return result
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'error' as const,
                  finishedAt: new Date().toISOString(),
                  message,
                }
              : j,
          ),
        )
        throw e
      }
    },
    [],
  )

  const value = useMemo<JobContextValue>(() => {
    const running = jobs.filter((j) => j.status === 'running')
    return {
      jobs,
      running,
      isKindRunning: (kind) => running.some((j) => j.kind === kind),
      anyAgentRunning: running.some((j) => j.kind !== 'save'),
      startJob,
      dismissJob,
      clearFinished,
    }
  }, [jobs, startJob, dismissJob, clearFinished])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useJobs() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useJobs outside JobProvider')
  return ctx
}
