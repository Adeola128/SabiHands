import React from 'react';
import { Field } from '../redesign/fields';
import { ABROAD, PLACES } from '../lib/choices';

/** The state is picked, so Lagos is always "Lagos". The town is typed. */
const Place: React.FC<{ state: string; town: string; onState: (value: string) => void; onTown: (value: string) => void }> = ({ state, town, onState, onTown }) => (
  <>
    <div className="r-f">
      <label htmlFor="state">State</label>
      <select id="state" name="state" className={state ? 'on' : ''} value={state} autoComplete="address-level1" onChange={(event) => onState(event.target.value)}>
        <option value="">Choose a state</option>
        {PLACES.map((one) => <option key={one} value={one}>{one}</option>)}
      </select>
    </div>
    <Field id="location" label={state === ABROAD ? 'City and country' : 'City or town'} placeholder={state === ABROAD ? 'Accra, Ghana' : 'Ibadan'} autoComplete="address-level2" maxLength={80} value={town} onChange={onTown} />
  </>
);
export default Place;
