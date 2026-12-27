class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://xavier-perez.com/heme/"
  version "0.2.4"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.2.4/heme-v0.2.4-macos-arm64.tar.gz"
      sha256 "86000aa282b491105153a74ccafb4669c09c59994312cc67b39e2f9746dbb3a0"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.2.4/heme-v0.2.4-linux-arm64.tar.gz"
      sha256 "b1b9bb348547a11afeac27d21f2edebaf5b6156338a3409da8a02c449f4c89e5"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.2.4/heme-v0.2.4-linux-x86_64.tar.gz"
      sha256 "b6d95f236573940071f56871de3c825dbbf31cd25e0f3f6273acc5e5b072bd75"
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
