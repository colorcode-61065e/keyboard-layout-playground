import { useState } from 'react'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createMultiPropertyFixture, MULTI_PROPERTY_CASES } from '../features/layout-editor/inspector/multiPropertyFixtures'
import type { MultiPropertyCase } from '../features/layout-editor/inspector/multiPropertyFixtures'

export function MultiPropertyShowcase() {
  const [scenario, setScenario] = useState<MultiPropertyCase>('profiles')
  const layout = createMultiPropertyFixture(scenario)
  return <section id="multi-key-properties" className="multi-property-case" aria-label="Multi-key Property review"><h2>Multi-key Properties</h2>
    <p>Choose a case to reset this example. All three keys start selected; use Selection to edit them together, or drag the background to select an area.</p>
    <label className="inspector-field"><span>Multi Property case</span><select value={scenario} onChange={event => setScenario(event.target.value as MultiPropertyCase)}>
      {MULTI_PROPERTY_CASES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <DisplayPreferenceEditor key={scenario} layout={layout} initialSelection={{ selectedKeyIds: layout.keys.map(key => key.id), activeKeyId: layout.keys[0].id }} />
  </section>
}
