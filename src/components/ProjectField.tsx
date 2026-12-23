'use client'

import { useId } from 'react'

import { FIELD, LABEL } from '@/components/button-styles'
import { NAME_MAX } from '@/lib/validations/palette'

export const NEW_PROJECT = '__new__'

/** Which project a palette goes to: an existing one by id, or NEW_PROJECT with a name. */
export interface ProjectChoice {
  projectId: string
  newName: string
}

/** The preferred project if it is in the list, else the most recent one, else a new one. */
export function initialProjectChoice(projects: Array<{ id: string }>, preferred?: string | null): ProjectChoice {
  const pick = projects.find((p) => p.id === preferred) ?? projects[0]
  return { projectId: pick?.id ?? NEW_PROJECT, newName: projects.length === 0 ? 'My project' : '' }
}

export function toDestination(choice: ProjectChoice): { projectId: string } | { newProjectName: string } {
  return choice.projectId === NEW_PROJECT ? { newProjectName: choice.newName } : { projectId: choice.projectId }
}

/** Pick a project, or name a new one. With no projects yet, only the name shows. */
export function ProjectField({
  projects,
  value,
  onChange,
}: {
  projects: Array<{ id: string; name: string }>
  value: ProjectChoice
  onChange: (next: ProjectChoice) => void
}) {
  const selectId = useId()
  const nameId = useId()
  const isNew = value.projectId === NEW_PROJECT

  return (
    <div className="space-y-3">
      {projects.length > 0 && (
        <div>
          <label htmlFor={selectId} className={LABEL}>
            Project
          </label>
          <select
            id={selectId}
            value={value.projectId}
            onChange={(e) => onChange({ ...value, projectId: e.target.value })}
            className={`${FIELD} mt-1`}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={NEW_PROJECT}>New project…</option>
          </select>
        </div>
      )}
      {isNew && (
        <div>
          <label htmlFor={nameId} className={LABEL}>
            {projects.length > 0 ? 'New project name' : 'Project'}
          </label>
          <input
            id={nameId}
            value={value.newName}
            onChange={(e) => onChange({ ...value, newName: e.target.value })}
            maxLength={NAME_MAX}
            required
            placeholder="For example, Ultramarines"
            className={`${FIELD} mt-1`}
          />
        </div>
      )}
    </div>
  )
}
