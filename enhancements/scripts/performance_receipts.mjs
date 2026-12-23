// Native fixtures own their workloads and time budgets. Validate observations
// before including them in a passing receipt. Keep raw data in the native case.
import path from 'node:path';

function require_sample(condition, name) {
  if (!condition) throw Error('Missing or invalid performance sample: ' + name);
}

function duration(value, name) {
  require_sample(Number.isFinite(value) && value >= 0, name);
  return value;
}

function count(value, name, minimum = 1) {
  require_sample(Number.isSafeInteger(value) && value >= minimum, name);
  return value;
}

function series(rows, name, size) {
  require_sample(Array.isArray(rows) && rows.length && (size === undefined || rows.length === size), name);
  return rows;
}

// Use nearest ranks for the upper tail and the mean of the center pair for p50.
export function timing_ms(values, name) {
  const sorted = series(values, name).map(value => duration(value, name)).sort((a, b) => a - b);
  const n = sorted.length;
  return {count:n, median:(sorted[(n-1)>>1] + sorted[n>>1])/2, p95:sorted[Math.ceil(n*.95)-1], max:sorted[n-1]};
}

function fields(rows, keys, size) {
  series(rows, keys.join('/'), size);
  return Object.fromEntries(keys.map(key => [key, timing_ms(rows.map(row => row[key]), key)]));
}

function fence_timings(data) {
  const names = new Set(series(data.samples, 'documents').map(row => row.name));
  require_sample(names.size === data.samples.length && ['tall',1,20,100,1000,'deep'].every(name => names.has(name)), 'fence matrix');
  return data.samples.map(row => {
    const phases = {};
    for (const name of ['open','reveal','focus','edit','scroll','idle']) {
      const phase = row[name];
      count(phase?.frames, name + ' frames');
      phases[name] = {
        frames:phase.frames, max_gap_ms:duration(phase.max_gap_ms, name),
        pending_ms:duration(phase.pending_ms, name + ' pending'),
        over_50_ms:count(phase.over_50_ms, name + ' stalls', 0)
      };
    }
    const work = {};
    for (const key of ['scans','reader_queries','diagram_queries','bounds','styles','height_reads','copy_writes','refreshes']) {
      work[key] = count(row.edit[key], key, 0);
    }
    require_sample(row.undo?.cm && row.undo.native && row.undo.connected, 'undo restores native content');
    const input = fields(row.input, ['dispatch_ms','model_ms','frame_ms','model_frame_ms'], 24);
    require_sample(row.input.every(item => item.model_frame_ms >= item.model_ms), 'model frame order');
    const wheel = series(row.bursts, 'opposite wheel bursts', 2).map((burst,index) => {
      require_sample(index ? burst.delta < 0 : burst.delta > 0, 'wheel motion direction');
      const events = series(burst.wheel, 'wheel events');
      require_sample(events.length >= 2, 'coalesced wheel burst');
      const moved = events.filter(event => event.move_ms !== undefined);
      return {frame_ms:timing_ms(events.map(event => event.frame_ms), 'wheel frame'),
        move_ms:timing_ms(moved.map(event => event.move_ms), 'wheel motion'),
        tail_ms:duration(burst.tail_ms, 'wheel tail')};
    });
    if (row.name === 'deep') require_sample(row.busy === true && row.placeholder === true, 'cold busy-mode fence');
    const editor_ms = duration(row.editor_ms, 'mounted editor');
    require_sample(row.ready_ms >= editor_ms, 'editor before highlight');
    return {scenario:row.name, chars:row.chars, nodes:row.fence_nodes,
      open_frame_ms:duration(row.open_frame_ms, 'first fence'), editor_ms, ready_ms:duration(row.ready_ms, 'highlight'),
      click_ms:duration(row.click_ms, 'click'), focus_ms:duration(row.focus_ms, 'focus'),
      input, wheel, phases, edit_work:work};
  });
}

function drag_timings(rows) {
  return rows.map(row => {
    const inputs = count(row.inputs, 'drag events');
    require_sample(row.trusted === inputs && row.latencies.length <= inputs, 'trusted geometry changes');
    return {scenario:row.name ?? [row.kind,row.identity,row.count,row.edge].join('/'), inputs,
      geometry_ms:timing_ms(row.latencies, 'drag response'), frame_gap_ms:timing_ms(row.gaps, 'drag frames'),
      tail_ms:duration(row.tail_ms, 'drag tail')};
  });
}

function git_timings({metrics}) {
  const refresh = series(metrics.refresh_ms, 'Git refresh', 20);
  const n = count(metrics.samples, 'Git interval count');
  const p95 = duration(metrics.p95_ms, 'Git interval p95');
  const max = duration(metrics.max_ms, 'Git interval max');
  require_sample(max >= p95, 'Git interval order');
  return {refresh_ms:timing_ms(refresh, 'refresh'), interval_ms:{count:n,p95,max}};
}

export function performance_samples(fixture, data) {
  switch (path.basename(fixture ?? '')) {
    case 'fence_response_native.js':
      return fence_timings(data);
    case 'git_responsiveness_native.js':
    case 'git_scale_native.js':
      return git_timings(data);
    case 'explorer_stable_native.js':
      require_sample(data.trusted === 20, 'explorer trusted clicks');
      return fields(data.samples, ['opened_ms','next_frame_ms'], 20);
    case 'sidebar_resize_native.js': {
      const loads = ['short','paragraphs','fences_20','fences_100','fences_1000','split_1000','activity_down','activity_up'];
      const rows = data.samples.filter(row => loads.includes(row.name));
      require_sample(new Set(rows.map(row => row.name)).size === loads.length, 'sidebar loads');
      const timings = drag_timings(series(rows, 'sidebar cases', loads.length));
      return timings.map((summary,index) => {
        const row = rows[index], activity = row.name.startsWith('activity_');
        const legs = series(row.legs, 'drag paths', activity ? 1 : 2);
        require_sample(legs.every(leg => leg.responses > 0 && leg.responses <= leg.inputs), 'continuous motion');
        require_sample(legs.reduce((total,leg) => total + leg.inputs, 0) === row.inputs &&
          legs.reduce((total,leg) => total + leg.responses, 0) === row.latencies.length, 'path counts');
        if (activity) require_sample(legs[0].cleared && legs[0].markers?.length, 'activity feedback');
        return {...summary, update_gap_ms:timing_ms(row.updates, 'visible movement'),
          refreshes:count(row.refresh, 'editor refreshes', 0), bounds:count(row.rects, 'bounds', 0),
          slot_reads:count(row.slot_reads, 'icon bounds', activity ? 1 : 0)};
      });
    }
    case 'preview_resize_native.js': {
      const rows = drag_timings(series(data.samples, 'preview loads', 12));
      require_sample(new Set(rows.map(row => row.scenario)).size === rows.length, 'preview scenarios');
      return rows;
    }
    case 'search_preview_native.js': {
      const rows = series(data.wheel_samples, 'preview wheel', 4);
      return rows.map((row,index) => {
        require_sample(row.trusted && row.kind === (index === 2 ? 'source' : 'markdown'), 'preview kind');
        const first = duration(row.first_frame_ms, 'first content motion');
        const tail = duration(row.scroll_tail_ms, 'last content motion');
        require_sample(first <= tail, 'preview wheel order');
        return {scenario:row.kind, first_frame_ms:first, scroll_tail_ms:tail};
      });
    }
    case 'navigation_links_native.js':
      return fields(data.latencies, ['first_frame_ms','ready_ms']);
    case 'code_wheel_native.js':
      return fields(data.inputs, ['frame_ms']);
    case 'math_stability_native.js':
      require_sample(data.wheel.length >= 20, 'math wheel');
      return {wheel:fields(data.wheel, ['frame_ms']), edit_ms:timing_ms(data.edits, 'math input')};
    case 'code_edit_stability_native.js': {
      require_sample(data.trusted_inputs >= count(data.cycles, 'edit cycles'), 'edit events');
      const rows = series(data.samples, 'editor snapshots', data.cycles + 2);
      require_sample(rows[0].stage === 'initial' && rows.at(-1).stage === 'settled', 'editor lifecycle');
      const usage = key => {
        const values = rows.map(row => count(row[key], key, 0));
        return {initial:values[0], peak:Math.max(...values), settled:values.at(-1)};
      };
      // The Chromium heap counter is optional and GC-dependent. Do not treat
      // a change between snapshots as a leak or substitute zero when absent.
      return {cycles:data.cycles, input_frame_ms:timing_ms(series(data.input_frames, 'input frames', data.trusted_inputs), 'input'),
        nodes:usage('node_count'), children:usage('write_children'),
        heap_bytes:rows.every(row => Number.isSafeInteger(row.heap)) ? usage('heap') : null};
    }
    case 'terminal_startup_native.js': {
      const rows = data.samples.filter(row => row.round !== undefined);
      require_sample(rows.length === 3 && rows.every((row,i) => row.round === i), 'terminal launches');
      const keys = ['frame_ms','output_ms'];
      return {first:{frame_ms:duration(rows[0].frame_ms,'first panel'),output_ms:duration(rows[0].output_ms,'first output')},
        subsequent:fields(rows.slice(1), keys)};
    }
  }
}
