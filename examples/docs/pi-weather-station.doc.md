# How a Pi weather station works

This is a sample document. It shows the three things a document is made of: short text, artifacts you can play with, and nothing else. The readings in the terminal are made up, and say so.

## The idea in one picture

A weather station is three jobs in a row. Something measures the air, something reads and stores the measurement, and something shows it to you.

```artifact idea
{
  "format": "drawing",
  "slots": {
    "skin": { "value": "notepad" },
    "title": { "value": "How a Pi weather station works" },
    "box1_title": { "value": "sensor" },
    "box1_note": { "value": "temp + humidity" },
    "box1_detail": { "value": "Measures the air and passes the numbers to the Pi." },
    "box2_title": { "value": "Raspberry Pi" },
    "box2_note": { "value": "reads the sensor" },
    "box2_detail": { "value": "A small script asks the sensor for a reading and saves it." },
    "box3_title": { "value": "dashboard" },
    "box3_note": { "value": "chart on phone" },
    "box3_detail": { "value": "A web page served by the Pi that charts the saved readings." },
    "highlight": { "value": "2" },
    "highlight_label": { "value": "the brain" }
  }
}
```

## The computer in the middle

The middle box is a **Raspberry Pi**: a whole computer on one board. The sensor's wires go to the 40-pin header. Hover a part to see what it does, and drag to turn the board around.

```artifact pi
{
  "format": "breakdown",
  "slots": {
    "object": { "value": "raspberry-pi" },
    "title": { "value": "What's on a Raspberry Pi 4" },
    "tagline": { "value": "A whole computer on one small board" }
  }
}
```

## Taking a reading

The Pi runs a short script on a timer. Each run asks the sensor once and saves what comes back. The script name and the numbers below are examples, not output from a real station.

```artifact reading
{
  "format": "terminal",
  "slots": {
    "name": { "value": "Taking a reading" },
    "tagline": { "value": "One script, one reading" },
    "command": { "value": "python3 read_sensor.py", "illustrative": true },
    "command_detail": { "value": "An example script name. It asks the sensor for one reading." },
    "log1": { "value": "asking the sensor for a reading", "illustrative": true },
    "result1": { "value": "temperature 21.4 °C", "illustrative": true },
    "result2": { "value": "humidity 48 %", "illustrative": true },
    "result3": { "value": "saved to readings.csv", "illustrative": true },
    "badge": { "value": "one reading saved" },
    "caption": { "value": "illustrative command and output" }
  }
}
```

That is the whole loop: measure, save, show. Everything else is doing it again a minute later.
