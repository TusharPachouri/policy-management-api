const { expect } = require('chai');
const { parseDateOnly, resolveSchedule } = require('../src/utils/dates');

describe('parseDateOnly', () => {
  it('reads a calendar date as UTC', () => {
    expect(parseDateOnly('2018-11-02').toISOString()).to.equal('2018-11-02T00:00:00.000Z');
  });

  for (const value of ['2024-02-31', '2024-13-01', '02/11/2018', '', undefined]) {
    it(`rejects ${JSON.stringify(value)}`, () => expect(parseDateOnly(value)).to.equal(null));
  }
});

describe('resolveSchedule', () => {
  const friday = new Date(2027, 0, 1, 10, 0, 0);

  it('combines a date and time in local time', () => {
    expect(resolveSchedule('2027-01-03', '18:30', friday)).to.deep.equal(new Date(2027, 0, 3, 18, 30));
  });

  it('uses the next occurrence of a weekday', () => {
    expect(resolveSchedule('Monday', '09:00', friday)).to.deep.equal(new Date(2027, 0, 4, 9));
    expect(resolveSchedule('friday', '10:30:15', friday)).to.deep.equal(new Date(2027, 0, 1, 10, 30, 15));
    expect(resolveSchedule('friday', '09:00', friday)).to.deep.equal(new Date(2027, 0, 8, 9));
  });

  it('uses the calendar day of the caller when an offset is given', () => {
    // Friday 20:00 UTC is already Saturday 01:30 in India.
    const now = new Date('2027-01-01T20:00:00Z');
    expect(resolveSchedule('saturday', '09:00', now, 330).toISOString()).to.equal('2027-01-02T03:30:00.000Z');
    expect(resolveSchedule('friday', '23:00', now, 330).toISOString()).to.equal('2027-01-08T17:30:00.000Z');
  });

  for (const [day, time] of [
    ['2027-01-03', '24:00'],
    ['2027-02-30', '10:00'],
    ['someday', '10:00'],
    [undefined, undefined],
  ]) {
    it(`rejects ${day} ${time}`, () => expect(resolveSchedule(day, time, friday)).to.equal(null));
  }
});
