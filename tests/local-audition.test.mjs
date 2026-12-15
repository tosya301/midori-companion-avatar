import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLineLyrics, localPlaybackState, readLocalLyrics } from '../assets/local-audition/model.mjs';
import { hasPlaybackTrack, resolveLyricPresentation } from '../lyrics-stage/original/lyric-presentation.mjs';

test('generic LRC parser sorts multiple timestamps and fractions without inventing words', () => {
  // Entirely synthetic test text, not song lyrics.
  assert.deepEqual(parseLineLyrics('[ar:Fixture]\n[00:02.5][00:01.123]Test B\n[00:00.01]Test A'), [
    {timeMs:10,text:'Test A'}, {timeMs:1123,text:'Test B'}, {timeMs:2500,text:'Test B'},
  ]);
  for (const value of ['',null,'no timestamps','[00:99]invalid','a'.repeat(200001)]) assert.throws(()=>parseLineLyrics(value));
});
test('timed lyrics honor LRC offsets and never render before zero', () => {
  assert.deepEqual(parseLineLyrics('[offset:+200]\n[00:00.10]A\n[00:02.00]B').map(l => l.timeMs), [0, 1800]);
  assert.equal(parseLineLyrics('[offset:-450]\n[00:00.50]A')[0].timeMs, 950);
});
test('audio is the local source clock, with honest local rather than Spotify connection', () => {
  const audio={duration:250.908,currentTime:42.123,paused:false,ended:false};
  const state=localPlaybackState(audio,[{timeMs:0,text:'Test line'}],'ready');
  assert.equal(state.playback.positionMs,42123);
  assert.equal(state.connection,'local');
  assert.equal(state.source,'local-audition');
  assert.equal(state.track.durationMs,250908);
  assert.equal(state.playback.isPlaying,true);
  assert.equal(localPlaybackState({...audio,paused:true},[],'ready').playback.isPlaying,false);
  assert.equal(localPlaybackState(audio,[],'loading',true).playback.state,'buffering');
  assert.equal(localPlaybackState({...audio,ended:true},[],'ready').playback.isPlaying,false);
});
test('Original accepts explicit local playback but not disconnected remote tracks', () => {
  const track={title:'Test title',artist:'Test artist'};
  const local={connection:'local',source:'local-audition',track,lyrics:{lines:[]}};
  assert(hasPlaybackTrack(local));
  assert.equal(resolveLyricPresentation(local).title,'Test title');
  assert(!hasPlaybackTrack({...local,source:'remote'}));
  assert(!hasPlaybackTrack({...local,connection:'offline'}));
  assert(hasPlaybackTrack({connection:'connected',track}));
  assert(!hasPlaybackTrack({connection:'connected',track:null}));
});
test('UTF-8 file lyrics keep the chosen track distinct from the bundled example', async () => {
  const lrc = Object.assign(new Blob(['\uFEFF[ti:Test title]\r\n[ar:Studio]\r\n[00:02.5][00:00.04]Test']), {name:'track.LRC'});
  const song = await readLocalLyrics(lrc, 'fallback.wav');
  assert.deepEqual(song, {title:'Test title',artist:'Studio',lines:[{timeMs:40,text:'Test'},{timeMs:2500,text:'Test'}]});
  const state = localPlaybackState({duration:NaN,currentTime:0.12}, [{timeMs:0,text:'wrong'}], 'ready', false,
    {...song, id:'local-file:1',durationMs:9000,url:'blob:private'});
  assert.deepEqual(state.track, {id:'local-file:1', type:'track',title:'Test title',artist:'Studio',album:'',durationMs:9000,artworkUrl:''});
  assert.deepEqual(state.lyrics, {source:'本地 LRC',status:'ready',lines:song.lines});
  assert.equal(state.playback.positionMs,120);
  assert.equal(hasPlaybackTrack(state),true);
  assert.doesNotMatch(JSON.stringify(state), /private|wrong|Ina|ないない|LRCLIB/);
});
test('file lyrics reject invalid encodings, unbounded expansion and missing times', async () => {
  const read = data => readLocalLyrics(Object.assign(new Blob([data]),{name:'song.lrc'}),'demo.take.mp3');
  assert.equal((await read('[00:00]Test')).title,'demo.take');
  await assert.rejects(read(new Uint8Array([0xff,0xfe,0x6e])), /UTF-8/);
  await assert.rejects(read('invalid text'), /时间标记/);
  await assert.rejects(read('[00:00]'.repeat(2001)), /时间标记/);
  await assert.rejects(read('[00:00]'.repeat(250) + 'b'.repeat(1000)), /时间标记/);
  await assert.rejects(read('a'.repeat(512 * 1024 + 1)), /512/);
});
