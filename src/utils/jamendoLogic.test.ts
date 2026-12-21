import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JAMENDO_DEFAULT_LIMIT,
  JAMENDO_MAX_LIMIT,
  clampJamendoLimit,
  clampJamendoOffset,
  isAllowedDownloadUrl,
  isAllowedStreamUrl,
  mapJamendoVibe,
  normalizeJamendoAlbum,
  normalizeJamendoArtist,
  normalizeJamendoTrack,
  safeJamendoImage,
  type RawJamendoTrack,
} from '../../shared/jamendo';

const STREAM_URL =
  'https://prod-1.storage.jamendo.com/?trackid=1545361&format=mp32&from=abc';
const DOWNLOAD_URL = 'https://prod-1.storage.jamendo.com/download/track/1545361/mp32/';

function rawTrack(overrides: Partial<RawJamendoTrack> = {}): RawJamendoTrack {
  return {
    id: '1545361',
    name: 'Master Beat inside Lofi',
    duration: 264,
    artist_id: '508810',
    artist_name: 'Lysergic Tempo',
    album_id: '333509',
    album_name: 'Master Beat inside Lofi',
    license_ccurl: 'http://creativecommons.org/licenses/by-nc-nd/3.0/',
    releasedate: '2018-05-10',
    album_image: 'https://usercontent.jamendo.com?type=album&id=333509&width=300',
    audio: STREAM_URL,
    audiodownload: DOWNLOAD_URL,
    audiodownload_allowed: true,
    shareurl: 'https://www.jamendo.com/track/1545361',
    musicinfo: {
      speed: '',
      tags: { genres: ['hiphop', 'lofi'], instruments: [], vartags: [] },
    },
    licenses: { ccnc: 'true', ccnd: 'true', ccsa: 'false' },
    ...overrides,
  };
}

test('clampJamendoLimit enforces Jamendo bounds and falls back on junk', () => {
  assert.equal(clampJamendoLimit(10), 10);
  assert.equal(clampJamendoLimit('25'), 25);
  assert.equal(clampJamendoLimit(9999), JAMENDO_MAX_LIMIT);
  assert.equal(clampJamendoLimit(0), JAMENDO_DEFAULT_LIMIT);
  assert.equal(clampJamendoLimit(-5), JAMENDO_DEFAULT_LIMIT);
  assert.equal(clampJamendoLimit('all'), JAMENDO_DEFAULT_LIMIT);
  assert.equal(clampJamendoLimit(undefined, 7), 7);
  assert.equal(clampJamendoLimit(3.9), 3);
});

test('clampJamendoOffset never returns a negative offset', () => {
  assert.equal(clampJamendoOffset(40), 40);
  assert.equal(clampJamendoOffset('12'), 12);
  assert.equal(clampJamendoOffset(-3), 0);
  assert.equal(clampJamendoOffset('nope'), 0);
});

test('isAllowedStreamUrl only accepts https jamendo stream URLs with a trackid', () => {
  assert.equal(isAllowedStreamUrl(STREAM_URL), true);
  // Reject arbitrary or downgraded origins.
  assert.equal(isAllowedStreamUrl('https://evil.example/?trackid=1'), false);
  assert.equal(isAllowedStreamUrl('http://prod-1.storage.jamendo.com/?trackid=1'), false);
  assert.equal(isAllowedStreamUrl('https://prod-1.storage.jamendo.com/?format=mp32'), false);
  assert.equal(isAllowedStreamUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedStreamUrl(''), false);
  assert.equal(isAllowedStreamUrl(undefined), false);
});

test('isAllowedDownloadUrl only accepts jamendo download paths over https', () => {
  assert.equal(isAllowedDownloadUrl(DOWNLOAD_URL), true);
  assert.equal(isAllowedDownloadUrl('https://storage.jamendo.com/download/a2437/mp32/'), true);
  assert.equal(isAllowedDownloadUrl('https://evil.example/download/track/1/mp32/'), false);
  assert.equal(isAllowedDownloadUrl('https://prod-1.storage.jamendo.com/track/1'), false);
  assert.equal(isAllowedDownloadUrl('http://prod-1.storage.jamendo.com/download/track/1/mp32/'), false);
});

test('safeJamendoImage keeps jamendo artwork and drops other hosts', () => {
  assert.equal(
    safeJamendoImage('https://usercontent.jamendo.com?type=album&id=333509&width=300'),
    'https://usercontent.jamendo.com/?type=album&id=333509&width=300',
  );
  assert.equal(safeJamendoImage('https://evil.example/cover.jpg'), null);
  assert.equal(safeJamendoImage('http://usercontent.jamendo.com/cover.jpg'), null);
  assert.equal(safeJamendoImage(''), null);
});

test('mapJamendoVibe maps genres to WryxHub playlist vibes', () => {
  // A lofi hiphop track must win over the generic hiphop -> raid mapping.
  assert.equal(mapJamendoVibe(['hiphop', 'lofi']), 'lofi');
  assert.equal(mapJamendoVibe(['Lo-Fi']), 'lofi');
  assert.equal(mapJamendoVibe(['rock']), 'raid');
  assert.equal(mapJamendoVibe(['metal', 'hardcore']), 'raid');
  assert.equal(mapJamendoVibe(['electronic']), 'synthwave');
  assert.equal(mapJamendoVibe(['synthwave']), 'synthwave');
  assert.equal(mapJamendoVibe(['ambient']), 'ambient');
  assert.equal(mapJamendoVibe(['chillout']), 'ambient');
});

test('mapJamendoVibe falls back to speed and then ambient', () => {
  assert.equal(mapJamendoVibe(['polka'], 'veryhigh'), 'raid');
  assert.equal(mapJamendoVibe(['polka'], 'high'), 'raid');
  assert.equal(mapJamendoVibe(['polka'], 'medium'), 'synthwave');
  assert.equal(mapJamendoVibe(['polka'], 'low'), 'ambient');
  assert.equal(mapJamendoVibe([], undefined), 'ambient');
  assert.equal(mapJamendoVibe(undefined), 'ambient');
});

test('normalizeJamendoTrack maps metadata, licence flags and stream permission', () => {
  const track = normalizeJamendoTrack(rawTrack());

  assert.equal(track.id, '1545361');
  assert.equal(track.title, 'Master Beat inside Lofi');
  assert.equal(track.artist, 'Lysergic Tempo');
  assert.equal(track.album, 'Master Beat inside Lofi');
  assert.equal(track.albumId, '333509');
  assert.equal(track.durationSec, 264);
  assert.equal(track.vibe, 'lofi');
  assert.deepEqual(track.genres, ['hiphop', 'lofi']);
  assert.equal(track.streamAllowed, true);
  assert.equal(track.streamUrl, STREAM_URL);
  assert.equal(track.downloadAllowed, true);
  assert.equal(track.downloadUrl, DOWNLOAD_URL);
  assert.equal(track.nonCommercial, true);
  assert.equal(track.noDerivatives, true);
  assert.equal(track.shareAlike, false);
  assert.equal(track.licenseCcurl, 'http://creativecommons.org/licenses/by-nc-nd/3.0/');
});

test('normalizeJamendoTrack refuses playback when Jamendo returns no usable stream', () => {
  const blocked = normalizeJamendoTrack(rawTrack({ audio: '' }));
  assert.equal(blocked.streamAllowed, false);
  assert.equal(blocked.streamUrl, null);

  const spoofed = normalizeJamendoTrack(rawTrack({ audio: 'https://evil.example/?trackid=1' }));
  assert.equal(spoofed.streamAllowed, false);
  assert.equal(spoofed.streamUrl, null);
});

test('normalizeJamendoTrack gates downloads on audiodownload_allowed', () => {
  const disallowed = normalizeJamendoTrack(
    rawTrack({ audiodownload_allowed: false, audiodownload: DOWNLOAD_URL }),
  );
  assert.equal(disallowed.downloadAllowed, false);
  assert.equal(disallowed.downloadUrl, null);
  // Streaming stays available; only downloads are restricted.
  assert.equal(disallowed.streamAllowed, true);

  const stringFlag = normalizeJamendoTrack(
    rawTrack({ audiodownload_allowed: 'false' as unknown as boolean }),
  );
  assert.equal(stringFlag.downloadAllowed, false);
  assert.equal(stringFlag.downloadUrl, null);
});

test('normalizeJamendoTrack handles Jamendo singles with no album', () => {
  const single = normalizeJamendoTrack(
    rawTrack({ album_id: '', album_name: '', album_image: '', image: 'https://usercontent.jamendo.com?type=track&id=1' }),
  );
  assert.equal(single.album, null);
  assert.equal(single.albumId, null);
  assert.equal(single.coverImage, 'https://usercontent.jamendo.com/?type=track&id=1');
  assert.equal(single.title, 'Master Beat inside Lofi');
});

test('normalizeJamendoTrack tolerates missing musicinfo and licences blocks', () => {
  const bare = normalizeJamendoTrack(
    rawTrack({ musicinfo: undefined, licenses: undefined, releasedate: '', shareurl: '' }),
  );
  assert.equal(bare.vibe, 'ambient');
  assert.deepEqual(bare.genres, []);
  assert.equal(bare.nonCommercial, false);
  assert.equal(bare.releasedate, null);
  assert.equal(bare.shareUrl, null);
});

test('normalizeJamendoArtist and normalizeJamendoAlbum strip untrusted URLs', () => {
  const artist = normalizeJamendoArtist({
    id: '369414',
    name: 'Molofino',
    image: 'https://usercontent.jamendo.com?type=artist&id=369414&width=300',
    website: 'javascript:alert(1)',
    joindate: '2011-06-14',
    shareurl: 'https://www.jamendo.com/artist/369414',
  });
  assert.equal(artist.id, '369414');
  assert.equal(artist.name, 'Molofino');
  assert.equal(artist.website, null);
  assert.equal(artist.shareUrl, 'https://www.jamendo.com/artist/369414');

  const album = normalizeJamendoAlbum({
    id: '2437',
    name: 'Chilly Winds',
    artist_id: '2446',
    artist_name: 'psystamp',
    releasedate: '2006-07-25',
    image: 'https://evil.example/album.jpg',
    shareurl: 'https://www.jamendo.com/album/2437',
  });
  assert.equal(album.id, '2437');
  assert.equal(album.artist, 'psystamp');
  assert.equal(album.image, null);
  assert.equal(album.releasedate, '2006-07-25');
});
