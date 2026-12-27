class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.4.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-v0.4.0-macos-arm64.tar.gz"
      sha256 "073dd0ea2220a65e980fee134a1d4dd47afff054b9c977e7bfb72adb30920614"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-v0.4.0-linux-arm64.tar.gz"
      sha256 "2bb7e41ce24759cbc727288dfd46ebba29a46c623c52d1229ab3fcef563c8db5"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-v0.4.0-linux-x86_64.tar.gz"
      sha256 "b13e1f026a59bb58e59481ae5e3197af734fbd9f38dc1a375747c8602b11567e"
    end
  end

  def install
    bin.install "heme"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme #{version}", shell_output("#{bin}/heme --version")
  end
end
