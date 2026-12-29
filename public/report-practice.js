'use strict'
// One-use handoff from oral, essay, mistake or report to the task form.
const ReportPractice = {
  suggestion: null,
  takeSuggestion() {
    const value = this.suggestion
    this.suggestion = null
    return value
  },
}
