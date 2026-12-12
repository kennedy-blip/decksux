import re


def relative_luminance(color):
    match = re.fullmatch(r"#([0-9a-fA-F]{6})", str(color))
    if not match:
        raise ValueError(f"Expected a six-digit hex color, received {color!r}")
    channels = [int(match.group(1)[index:index + 2], 16) for index in (0, 2, 4)]

    def linearize(channel):
        return (channel / 255) ** 2.4

    red, green, blue = map(linearize, channels)
    return 0.2126729 * red + 0.7151522 * green + 0.072175 * blue


def apca_contrast(text_color, background_color):
    text = relative_luminance(text_color)
    background = relative_luminance(background_color)
    if text > background:
        contrast = (text ** 0.56 - background ** 0.65) * 114.14
    else:
        contrast = (text ** 0.62 - background ** 0.56) * 114.14
    return 0 if abs(contrast) < 0.1 else contrast
