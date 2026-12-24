import React, { useState } from 'react';

const week = (at: string) => new Date(`${at}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const month = (at: string, long = false) => new Date(`${at}T12:00:00Z`).toLocaleDateString('en-GB', { month: long ? 'long' : 'short', ...(long && { year: 'numeric' }), timeZone: 'UTC' });
/** A round number at or above the biggest value, so the top line reads well */
const top = (max: number) => {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= max) ?? max;
};

/** New accounts each day, volunteers under organisations */
export const Signups: React.FC<{ days: { day: string; volunteers: number; organisations: number }[] }> = ({ days }) => {
  const [at, setAt] = useState<number | null>(null);
  const max = top(Math.max(...days.map((one) => one.volunteers + one.organisations)));
  const on = at === null ? null : days[at];
  return (
    <figure className="hq-chart">
      <figcaption className="hq-key"><span><i className="a" />Volunteers</span><span><i className="b" />Organisations</span></figcaption>
      <div className="hq-plot" onPointerLeave={() => setAt(null)}>
        {[max, max / 2, 0].map((line) => <div key={line} className="hq-line" style={{ bottom: `${(line / max) * 100}%` }}><span>{line}</span></div>)}
        <div className="hq-bars" role="img" aria-label={`New accounts in the last 30 days: ${days.reduce((n, one) => n + one.volunteers, 0)} volunteers and ${days.reduce((n, one) => n + one.organisations, 0)} organisations`}>
          {days.map((one, i) => (
            <div key={one.day} className={at === i ? 'on' : ''} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
              {one.organisations > 0 && <i className="b" style={{ height: `${(one.organisations / max) * 100}%` }} />}
              {one.volunteers > 0 && <i className="a" style={{ height: `${(one.volunteers / max) * 100}%` }} />}
            </div>
          ))}
        </div>
        {on && at !== null && (
          <div className="hq-tip" style={at > days.length / 2 ? { right: `${100 - (at / days.length) * 100 + 1}%` } : { left: `${((at + 1) / days.length) * 100 + 1}%` }}>
            <b>{week(on.day)}</b><span>Volunteers <em>{on.volunteers}</em></span><span>Organisations <em>{on.organisations}</em></span>
          </div>
        )}
      </div>
      <div className="hq-axis"><span>{week(days[0].day)}</span><span>{week(days[Math.floor(days.length / 2)].day)}</span><span>Today</span></div>
    </figure>
  );
};

export const Months: React.FC<{ title: string; rows: { month: string; value: number }[] }> = ({ title, rows }) => {
  const max = Math.max(1, ...rows.map((one) => one.value));
  return (
    <figure className="hq-months">
      <figcaption>{title}</figcaption>
      <div>
        {rows.map((one, i) => (
          <div key={one.month} title={`${month(one.month, true)}: ${one.value}`}>
            <b>{one.value}</b>
            <i style={{ height: `${(one.value / max) * 72}px` }} />
            <span>{month(one.month)}{i === rows.length - 1 && <em className="hq-hide"> so far</em>}</span>
          </div>
        ))}
      </div>
    </figure>
  );
};

export const Bars: React.FC<{ rows: { name: string; value: number; under?: string }[]; of?: number }> = ({ rows, of }) => {
  const max = of ?? Math.max(1, ...rows.map((one) => one.value));
  return (
    <ul className="hq-hbars">
      {rows.map((one) => (
        <li key={one.name}><span>{one.name}</span><b>{one.value.toLocaleString('en-NG')}</b><div><i style={{ width: `${(one.value / max) * 100}%` }} /></div>{one.under && <small>{one.under}</small>}</li>
      ))}
    </ul>
  );
};

export interface Cohort { month: string; size: number; ready1: number; back1: number; ready7: number; back7: number; ready30: number; back30: number }
export const Cohorts: React.FC<{ rows: Cohort[] }> = ({ rows }) => {
  const box = (back: number, ready: number) => {
    if (!ready) return <td className="soon">Too early</td>;
    const share = back / ready;
    return <td title={`${back} of ${ready}`} style={{ background: `rgb(11 154 99 / ${share ? 0.1 + share * 0.45 : 0})` }}><b>{Math.round(share * 100)}%</b><small>{back} of {ready}</small></td>;
  };
  return (
    <div className="hq-scroll">
      <table className="hq-cohorts">
        <thead><tr><th>Joined in</th><th>Volunteers</th><th>Back after a day</th><th>After a week</th><th>After a month</th></tr></thead>
        <tbody>{rows.map((one) => (
          <tr key={one.month}><th scope="row">{month(one.month, true)}</th><td>{one.size}</td>{box(one.back1, one.ready1)}{box(one.back7, one.ready7)}{box(one.back30, one.ready30)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
};
