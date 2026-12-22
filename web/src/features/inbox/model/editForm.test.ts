import { describe, expect, it } from 'vitest'
import { fixtureInbox } from '../fixtures'
import { formFromItem, toEdits, validate, type EditForm } from './editForm'

const [task, reminder] = fixtureInbox('2026-11-28')

describe('edit form', () => {
  it('formFromItem prefills a reminder’s due date and task defaults', () => {
    expect(reminder.type).toBe('reminder')
    if (reminder.type !== 'reminder') return
    expect(formFromItem(reminder)).toEqual({
      title: reminder.summary,
      size: 'XS',
      energy: 'medium',
      context: 'anywhere',
      plannedFor: reminder.doDate,
      due: reminder.doDate,
      firstStep: '',
    })
  })

  it('validate requires a title and limits lengths', () => {
    if (task.type !== 'task') throw new Error('Expected task fixture')
    const form = formFromItem(task)
    expect(validate({ ...form, title: '  ' })).toEqual({ title: 'Give the task a title.' })
    expect(validate({ ...form, title: 'x'.repeat(121) }).title).toMatch('120')
    expect(validate({ ...form, firstStep: 'x'.repeat(201) }).firstStep).toMatch('200')
    expect(validate(form)).toEqual({})
  })

  it('toEdits sends only changed fields, trims text and clears dates with null', () => {
    if (task.type !== 'task') throw new Error('Expected task fixture')
    const original = formFromItem(task)
    expect(toEdits(original, task)).toEqual({})
    const changed: EditForm = {
      ...original,
      title: `  ${original.title} today  `,
      size: 'M',
      plannedFor: '',
      firstStep: ` ${original.firstStep} `,
    }
    expect(toEdits(changed, task)).toEqual({ title: `${original.title} today`, size: 'M', doDate: null })
  })
})
